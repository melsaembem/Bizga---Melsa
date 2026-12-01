import * as XLSX from "xlsx";
import { Business } from "../types";
import {
  DUREN_SAWIT_AREAS,
  extractBusinessKelurahan,
  normalizeRtRw,
  stripKelurahanSuffix,
} from "./locationUtils";
import {
  BusinessBillingMap,
  computeBusinessBillingInfo,
  formatBillingDate,
} from "./billingUtils";

export interface ExportReviewRow {
  id: string;
  businessId: string;
  businessName?: string;
  businessCategory?: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type ExcelExportKind =
  | "all"
  | "businesses"
  | "payments"
  | "locations"
  | "reviews";

export interface ExportExcelOptions {
  kind?: ExcelExportKind;
  businesses: Business[];
  allBusinesses?: Business[];
  billingMap: BusinessBillingMap;
  monthlyFee: number;
  reviews?: ExportReviewRow[];
  scopeLabel?: string;
}

function getStatusLabel(status?: string): string {
  switch (status) {
    case "active":
      return "Aktif (Tayang)";
    case "pending":
      return "Menunggu Persetujuan";
    case "awaiting_payment":
      return "Menunggu Pembayaran Awal";
    case "rejected":
      return "Ditolak / Revisi";
    case "archived":
      return "Arsip";
    default:
      return "Aktif (Tayang)";
  }
}

function formatDateId(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatRtRwCell(raw?: string | null): string {
  const norm = normalizeRtRw(raw);
  if (norm) return norm;
  const trimmed = (raw || "").trim();
  return trimmed || "00";
}

function formatPhoneCell(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "-";
  return trimmed;
}

function buildAutoColWidths(
  rows: Record<string, unknown>[],
  headers: string[],
  maxCap = 44
) {
  return headers.map((header) => {
    let maxLen = header.length;
    for (const row of rows) {
      const val = row[header];
      const str = val === null || val === undefined ? "" : String(val);
      const firstLineLen = str.split(/\r?\n/)[0]?.length || 0;
      if (firstLineLen > maxLen) {
        maxLen = firstLineLen;
      }
    }
    return { wch: Math.min(Math.max(maxLen + 3, 10), maxCap) };
  });
}

function createNeatSheet(
  rows: Record<string, unknown>[],
  headers: string[],
  maxColWidth = 44
): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  ws["!cols"] = buildAutoColWidths(rows, headers, maxColWidth);
  ws["!rows"] = [{ hpt: 24 }, ...rows.map(() => ({ hpt: 20 }))];
  (ws as Record<string, unknown>)["!views"] = [
    { state: "frozen", xSplit: 0, ySplit: 1 },
  ];
  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(rows.length, 1), c: Math.max(headers.length - 1, 0) },
    }),
  };
  return ws;
}

function buildFileTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildBusinessRows(businesses: Business[]) {
  const headers = [
    "No",
    "Nama Usaha",
    "Kategori",
    "Status",
    "Nama Pendaftar",
    "No HP Pendaftar",
    "WhatsApp Usaha",
    "Kisaran Harga",
    "Kelurahan",
    "RT",
    "RW",
    "Alamat Usaha",
    "Alamat Rumah",
    "Patokan",
    "Jam Buka",
    "Jam Tutup",
    "Rating",
    "Jumlah Ulasan",
    "Alasan Penolakan",
    "Tanggal Daftar",
  ];

  const rows = businesses.map((b, idx) => ({
    No: idx + 1,
    "Nama Usaha": b.name || "-",
    Kategori: b.category || "-",
    Status: getStatusLabel(b.status),
    "Nama Pendaftar": b.registrant_name || "-",
    "No HP Pendaftar": formatPhoneCell(b.registrant_phone),
    "WhatsApp Usaha": formatPhoneCell(b.whatsapp),
    "Kisaran Harga": b.price || "-",
    Kelurahan: extractBusinessKelurahan(b) || "-",
    RT: formatRtRwCell(b.rt),
    RW: formatRtRwCell(b.rw),
    "Alamat Usaha": stripKelurahanSuffix(b.alamat) || "-",
    "Alamat Rumah": b.address || "-",
    Patokan: b.patokan || "-",
    "Jam Buka": b.jamBuka ? b.jamBuka.slice(0, 5) : "-",
    "Jam Tutup": b.jamTutup ? b.jamTutup.slice(0, 5) : "-",
    Rating: Number(b.rating || 0),
    "Jumlah Ulasan": Number(b.reviewCount || 0),
    "Alasan Penolakan": b.rejection_reason || "-",
    "Tanggal Daftar": formatDateId(b.createdAt),
  }));

  return { headers, rows };
}

function buildPaymentRows(
  businesses: Business[],
  billingMap: BusinessBillingMap,
  monthlyFee: number
) {
  const headers = [
    "No",
    "Nama Usaha",
    "Kategori",
    "Status Usaha",
    "Nama Pendaftar",
    "WhatsApp Usaha",
    "Kelurahan",
    "RT",
    "RW",
    "Tanggal Disetujui",
    "Jadwal Bulanan",
    "Pembayaran Terakhir",
    "Jatuh Tempo Berikutnya",
    "Status Tagihan",
    "Tarif Bulanan (Rp)",
  ];

  const rows = businesses.map((b, idx) => {
    const billingRecord = billingMap[b.id];
    const approvedIso = b.approved_at || billingRecord?.approvedAt || null;
    const lastPaidIso =
      b.last_payment_date || billingRecord?.lastPaymentDate || null;

    let billingStatusText = "Belum Disetujui";
    let nextDueText = "-";
    let scheduleDayText = "-";

    if (b.status === "awaiting_payment") {
      billingStatusText = "Menunggu Pembayaran Awal";
    } else if (b.status === "active") {
      const billing = computeBusinessBillingInfo({
        approvedAt: approvedIso,
        createdAt: b.createdAt,
        lastPaymentDate: lastPaidIso,
      });
      billingStatusText = billing.statusLabel;
      nextDueText = formatBillingDate(billing.nextDueDate);
      scheduleDayText = billing.anchorDay ? `Setiap Tgl ${billing.anchorDay}` : "-";
    } else if (b.status === "rejected") {
      billingStatusText = "Ditolak";
    } else if (b.status === "archived") {
      billingStatusText = "Diarsipkan";
    }

    return {
      No: idx + 1,
      "Nama Usaha": b.name || "-",
      Kategori: b.category || "-",
      "Status Usaha": getStatusLabel(b.status),
      "Nama Pendaftar": b.registrant_name || "-",
      "WhatsApp Usaha": formatPhoneCell(b.whatsapp),
      Kelurahan: extractBusinessKelurahan(b) || "-",
      RT: formatRtRwCell(b.rt),
      RW: formatRtRwCell(b.rw),
      "Tanggal Disetujui": formatDateId(approvedIso),
      "Jadwal Bulanan": scheduleDayText,
      "Pembayaran Terakhir": formatDateId(lastPaidIso),
      "Jatuh Tempo Berikutnya": nextDueText,
      "Status Tagihan": billingStatusText,
      "Tarif Bulanan (Rp)": monthlyFee,
    };
  });

  return { headers, rows };
}

function buildLocationRows(businesses: Business[]) {
  const headers = [
    "No",
    "Nama Usaha",
    "Kategori",
    "Status",
    "Kelurahan",
    "RT",
    "RW",
    "Alamat Usaha",
    "Alamat Rumah",
    "Patokan Lokasi",
    "Jam Operasional",
    "Link Google Maps",
  ];

  const rows = businesses.map((b, idx) => ({
    No: idx + 1,
    "Nama Usaha": b.name || "-",
    Kategori: b.category || "-",
    Status: getStatusLabel(b.status),
    Kelurahan: extractBusinessKelurahan(b) || "-",
    RT: formatRtRwCell(b.rt),
    RW: formatRtRwCell(b.rw),
    "Alamat Usaha": stripKelurahanSuffix(b.alamat) || "-",
    "Alamat Rumah": b.address || "-",
    "Patokan Lokasi": b.patokan || "-",
    "Jam Operasional":
      b.jamBuka || b.jamTutup
        ? `${(b.jamBuka || "-").slice(0, 5)} - ${(b.jamTutup || "-").slice(0, 5)}`
        : "-",
    "Link Google Maps": b.linkMaps || "-",
  }));

  return { headers, rows };
}

function buildReviewRows(
  reviews: ExportReviewRow[],
  businessMap: Map<string, Business>
) {
  const headers = [
    "No",
    "Nama Usaha",
    "Kategori",
    "Kelurahan",
    "RT",
    "RW",
    "Nama Pengulas",
    "Rating",
    "Komentar",
    "Tanggal Ulasan",
  ];

  const rows = reviews.map((r, idx) => {
    const biz = businessMap.get(r.businessId);
    return {
      No: idx + 1,
      "Nama Usaha": r.businessName || biz?.name || "-",
      Kategori: r.businessCategory || biz?.category || "-",
      Kelurahan: biz ? extractBusinessKelurahan(biz) || "-" : "-",
      RT: biz ? formatRtRwCell(biz.rt) : "-",
      RW: biz ? formatRtRwCell(biz.rw) : "-",
      "Nama Pengulas": r.userName || "-",
      Rating: Number(r.rating || 0),
      Komentar: r.comment || "-",
      "Tanggal Ulasan": formatDateId(r.createdAt),
    };
  });

  return { headers, rows };
}

function buildSummaryRows(
  businesses: Business[],
  billingMap: BusinessBillingMap,
  scopeLabel: string
) {
  const countByStatus = {
    active: businesses.filter((b) => (b.status || "active") === "active").length,
    pending: businesses.filter((b) => b.status === "pending").length,
    awaiting_payment: businesses.filter((b) => b.status === "awaiting_payment")
      .length,
    rejected: businesses.filter((b) => b.status === "rejected").length,
    archived: businesses.filter((b) => b.status === "archived").length,
  };

  let dueCount = 0;
  let paidCount = 0;
  for (const b of businesses) {
    if ((b.status || "active") !== "active") continue;
    const record = billingMap[b.id];
    const info = computeBusinessBillingInfo({
      approvedAt: b.approved_at || record?.approvedAt,
      createdAt: b.createdAt,
      lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
    });
    if (info.state === "paid") paidCount += 1;
    else dueCount += 1;
  }

  const rows: { Bagian: string; Keterangan: string; Jumlah: string | number }[] =
    [
      { Bagian: "Info Export", Keterangan: "Cakupan Data", Jumlah: scopeLabel },
      {
        Bagian: "Info Export",
        Keterangan: "Tanggal Export",
        Jumlah: new Date().toLocaleString("id-ID"),
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Total Data Usaha",
        Jumlah: businesses.length,
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Aktif (Tayang)",
        Jumlah: countByStatus.active,
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Menunggu Persetujuan",
        Jumlah: countByStatus.pending,
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Menunggu Pembayaran Awal",
        Jumlah: countByStatus.awaiting_payment,
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Ditolak / Revisi",
        Jumlah: countByStatus.rejected,
      },
      {
        Bagian: "Status Usaha",
        Keterangan: "Arsip",
        Jumlah: countByStatus.archived,
      },
      {
        Bagian: "Tagihan Bulanan",
        Keterangan: "Aktif & Lunas Bulan Ini",
        Jumlah: paidCount,
      },
      {
        Bagian: "Tagihan Bulanan",
        Keterangan: "Jatuh Tempo / Perlu Ditagih",
        Jumlah: dueCount,
      },
    ];

  for (const area of DUREN_SAWIT_AREAS) {
    const areaCount = businesses.filter(
      (b) => extractBusinessKelurahan(b).toLowerCase() === area.toLowerCase()
    ).length;
    rows.push({
      Bagian: "Per Kelurahan",
      Keterangan: `Kel. ${area}`,
      Jumlah: areaCount,
    });
  }

  const catCounts = new Map<string, number>();
  for (const b of businesses) {
    const cat = b.category || "Lainnya";
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }
  for (const [cat, count] of catCounts.entries()) {
    rows.push({
      Bagian: "Per Kategori",
      Keterangan: cat,
      Jumlah: count,
    });
  }

  return {
    headers: ["Bagian", "Keterangan", "Jumlah"],
    rows,
  };
}

export function exportBusinessesToExcel({
  kind = "all",
  businesses,
  allBusinesses,
  billingMap,
  monthlyFee,
  reviews = [],
  scopeLabel = "Semua",
}: ExportExcelOptions): string {
  const wb = XLSX.utils.book_new();
  const businessMap = new Map(
    (allBusinesses || businesses).map((b) => [b.id, b])
  );

  if (kind === "payments") {
    const { headers, rows } = buildPaymentRows(
      businesses,
      billingMap,
      monthlyFee
    );
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(rows, headers),
      "Data Pembayaran"
    );
  } else if (kind === "locations") {
    const { headers, rows } = buildLocationRows(businesses);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(rows, headers, 48),
      "Alamat & Lokasi"
    );
  } else if (kind === "reviews") {
    const { headers, rows } = buildReviewRows(reviews, businessMap);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(rows, headers, 52),
      "Ulasan & Rating"
    );
  } else if (kind === "businesses") {
    const { headers, rows } = buildBusinessRows(businesses);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(rows, headers),
      "Data Usaha"
    );
    const summary = buildSummaryRows(businesses, billingMap, scopeLabel);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(summary.rows, summary.headers),
      "Ringkasan"
    );
  } else {
    // "all": Full structured multi-sheet workbook covering every admin data category
    const bizSheet = buildBusinessRows(businesses);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(bizSheet.rows, bizSheet.headers),
      "Data Usaha"
    );

    const paymentTargets = businesses.filter(
      (b) => b.status === "awaiting_payment" || b.status === "active"
    );
    const paySheet = buildPaymentRows(
      paymentTargets.length > 0 ? paymentTargets : businesses,
      billingMap,
      monthlyFee
    );
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(paySheet.rows, paySheet.headers),
      "Pembayaran"
    );

    const locSheet = buildLocationRows(businesses);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(locSheet.rows, locSheet.headers, 48),
      "Alamat & Lokasi"
    );

    const exportedIds = new Set(businesses.map((b) => b.id));
    const scopedReviews = reviews.filter((r) => exportedIds.has(r.businessId));
    if (scopedReviews.length > 0) {
      const revSheet = buildReviewRows(scopedReviews, businessMap);
      XLSX.utils.book_append_sheet(
        wb,
        createNeatSheet(revSheet.rows, revSheet.headers, 52),
        "Ulasan"
      );
    }

    const summary = buildSummaryRows(businesses, billingMap, scopeLabel);
    XLSX.utils.book_append_sheet(
      wb,
      createNeatSheet(summary.rows, summary.headers),
      "Ringkasan"
    );
  }

  const safeScope = scopeLabel
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const prefixMap: Record<ExcelExportKind, string> = {
    all: "Bizga_Semua_Data",
    businesses: "Bizga_Data_Usaha",
    payments: "Bizga_Pembayaran",
    locations: "Bizga_Lokasi_Usaha",
    reviews: "Bizga_Ulasan",
  };
  const filename = `${prefixMap[kind]}_${safeScope || "Export"}_${buildFileTimestamp()}.xlsx`;

  XLSX.writeFile(wb, filename);
  return filename;
}
