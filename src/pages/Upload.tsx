import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../App";
import { CATEGORIES } from "../types";
import { useCategories } from "../lib/useCategories";
import {
  Store,
  Image as ImageIcon,
  Loader2,
  Send,
  ChevronLeft,
  Check,
  AlertCircle,
  Clock,
  Map as MapIcon,
  Globe,
  Phone,
  MapPin,
  Trash2,
  Upload as UploadIcon,
  MessageCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn, normalizeImageUrl } from "../lib/utils";
import {
  DUREN_SAWIT_AREAS,
  buildAddressWithKelurahanFallback,
  buildGoogleMapsEmbedUrl,
  extractBusinessKelurahan,
  extractCleanMapsUrl,
  isResolvableMapsUrl,
  parseLatLngFromMaps,
  stripKelurahanSuffix,
} from "../lib/locationUtils";
import {
  addDeviceRegisteredId,
  isBusinessOwnedByDevice,
} from "../lib/deviceRegistry";
import { useAdminSettings } from "../lib/useAdminSettings";

export default function Upload() {
  const { user, isAdmin } = useAuth();
  const { waMeNumber, displayWhatsapp } = useAdminSettings();
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const id = paramId || searchParams.get("edit");

  const { categories } = useCategories();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [originalStatus, setOriginalStatus] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    registrantName: "",
    registrantPhone: "",
    category: CATEGORIES[0] as string,
    description: "",
    price: "",
    minPrice: "",
    maxPrice: "",
    whatsapp: "",
    rt: "00",
    rw: "00",
    address: "", // Home Address
    photoURL: "",
    jamBuka: "08:00",
    jamTutup: "20:00",
    alamat: "", // Business Address
    kelurahan: DUREN_SAWIT_AREAS[0] as string,
    patokan: "", // Business Patokan
    linkMaps: "",
  });

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [photoLoadError, setPhotoLoadError] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [resolvedMapsUrl, setResolvedMapsUrl] = useState<string | null>(null);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const dashboardPath = isAdmin ? "/admin/dashboard" : "/riwayat";

  useEffect(() => {
    async function fetchBusiness() {
      if (!id) {
        setAccessDenied(false);
        return;
      }
      if (!isAdmin && !isBusinessOwnedByDevice(id)) {
        setAccessDenied(true);
        return;
      }
      setAccessDenied(false);
      try {
        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .eq("id", id)
          .single();

        if (error) throw error;

        if (data) {
          setOriginalStatus(data.status || "active");
          const priceStr = data.price || "";
          const priceMatch = priceStr.match(/\d+/g);
          const minP = priceMatch ? priceMatch[0] : "";
          const maxP = priceMatch && priceMatch.length > 1 ? priceMatch[1] : "";
          const parsedKelurahan = extractBusinessKelurahan({
            kelurahan: data.kelurahan,
            alamat: data.full_address,
            address: data.address,
          });

          setFormData({
            name: data.name,
            registrantName: data.registrant_name || "",
            registrantPhone: data.registrant_phone || "",
            category: data.category,
            description: data.description || "",
            price: priceStr,
            minPrice: minP
              ? new Intl.NumberFormat("id-ID").format(parseInt(minP))
              : "",
            maxPrice: maxP
              ? new Intl.NumberFormat("id-ID").format(parseInt(maxP))
              : "",
            whatsapp: data.whatsapp,
            rt: data.rt || "00",
            rw: data.rw || "00",
            address: data.address || "",
            photoURL: data.photo_url || "",
            jamBuka: data.jam_buka || "08:00",
            jamTutup: data.jam_tutup || "20:00",
            alamat: stripKelurahanSuffix(data.full_address || ""),
            kelurahan: parsedKelurahan || DUREN_SAWIT_AREAS[0],
            patokan: data.patokan || "",
            linkMaps: data.link_maps || "",
          });
        }
      } catch (err) {
        console.error(err);
      }
    }
    fetchBusiness();
  }, [id, isAdmin]);

  useEffect(() => {
    if (!id && categories.length > 0 && !categories.includes(formData.category)) {
      setFormData((prev) => ({ ...prev, category: categories[0] }));
    }
  }, [id, categories, formData.category]);

  // Resolve short/unparsed Google Maps links for exact live map pin preview
  useEffect(() => {
    const link = extractCleanMapsUrl(formData.linkMaps);
    if (!link || !isResolvableMapsUrl(link)) {
      setResolvedMapsUrl(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/maps/resolve?url=${encodeURIComponent(link)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          if (cancelled || !payload) return;
          if (typeof payload.coords === "string" && payload.coords) {
            setResolvedMapsUrl(
              `https://www.google.com/maps?q=${payload.coords}`
            );
          } else if (typeof payload.resolvedUrl === "string") {
            setResolvedMapsUrl(payload.resolvedUrl);
          }
        })
        .catch(() => {});
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [formData.linkMaps]);

  const formatIDRValue = (val: string) => {
    const digits = val.replace(/\D/g, "");
    if (!digits) return "";
    return new Intl.NumberFormat("id-ID").format(parseInt(digits));
  };

  const handleMinPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatIDRValue(e.target.value);
    const newFormData = { ...formData, minPrice: formatted };
    updateCombinedPrice(newFormData);
  };

  const handleMaxPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatIDRValue(e.target.value);
    const newFormData = { ...formData, maxPrice: formatted };
    updateCombinedPrice(newFormData);
  };

  const updateCombinedPrice = (data: typeof formData) => {
    let combined = "";
    if (data.minPrice && data.maxPrice) {
      combined = `Rp ${data.minPrice} - Rp ${data.maxPrice}`;
    } else if (data.minPrice) {
      combined = `Rp ${data.minPrice}`;
    } else if (data.maxPrice) {
      combined = `Rp ${data.maxPrice}`;
    }
    setFormData({ ...data, price: combined });
  };

  const processSelectedFile = (file: File) => {
    const isImage =
      file.type.startsWith("image/") ||
      /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(file.name);

    if (!isImage) {
      setNotification({
        type: "error",
        message: "File harus berupa gambar (JPG, PNG, WEBP, atau GIF).",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setNotification({
        type: "error",
        message: "Ukuran foto maksimal 10 MB.",
      });
      return;
    }

    setNotification(null);
    setPhotoLoadError(false);
    setImageFile(file);
    setFormData((prev) => ({ ...prev, photoURL: "" }));

    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingPhoto(false);

    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processSelectedFile(file);
      return;
    }

    // Also handle dragging an image URL directly from another browser tab
    const droppedUrl =
      e.dataTransfer?.getData("text/uri-list") ||
      e.dataTransfer?.getData("text/plain");
    if (droppedUrl && /^https?:\/\//i.test(droppedUrl.trim())) {
      const normalized = normalizeImageUrl(droppedUrl);
      setImageFile(null);
      setImagePreview(null);
      setPhotoLoadError(false);
      setFormData((prev) => ({ ...prev, photoURL: normalized }));
    }
  };

  const compressImageToDataUrl = (file: File): Promise<string | null> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(typeof reader.result === "string" ? reader.result : null);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          try {
            resolve(canvas.toDataURL("image/jpeg", 0.78));
          } catch {
            resolve(typeof reader.result === "string" ? reader.result : null);
          }
        };
        img.onerror = () =>
          resolve(typeof reader.result === "string" ? reader.result : null);
        if (typeof reader.result === "string") {
          img.src = reader.result;
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    try {
      const fileExt = file.name.split(".").pop() || "jpg";
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
      const filePath = `business-photos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("images")
        .upload(filePath, file, {
          contentType: file.type || "image/jpeg",
          cacheControl: "31536000",
          upsert: true,
        });

      if (uploadError) {
        console.warn("Supabase storage upload failed, using compressed image fallback:", uploadError.message);
        return await compressImageToDataUrl(file);
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("images").getPublicUrl(filePath);

      return publicUrl;
    } catch (err: any) {
      console.warn("Upload error, using compressed image fallback:", err);
      return await compressImageToDataUrl(file);
    }
  };

  const extractMissingColumnName = (errorMessage?: string): string | null => {
    if (!errorMessage) return null;
    const pgrstMatch = errorMessage.match(
      /Could not find the '([a-zA-Z0-9_]+)' column/i
    );
    if (pgrstMatch?.[1]) return pgrstMatch[1];

    const pgMatch = errorMessage.match(
      /column\s+"?([a-zA-Z0-9_]+)"?\s+(?:of relation\s+"?[a-zA-Z0-9_]+"?\s+)?does not exist/i
    );
    if (pgMatch?.[1]) return pgMatch[1];

    return null;
  };

  const saveBusinessWithSchemaFallback = async (
    mode: "insert" | "update",
    initialPayload: Record<string, any>,
    cleanAlamat: string,
    cleanKelurahan: string,
    targetId?: string
  ): Promise<{ id?: string; error: any }> => {
    const payload: Record<string, any> = { ...initialPayload };
    const optionalStrippable = new Set([
      "kelurahan",
      "registrant_name",
      "registrant_phone",
      "patokan",
      "full_address",
      "link_maps",
      "latitude",
      "longitude",
      "jam_buka",
      "jam_tutup",
      "rejection_reason",
      "updated_at",
      "rating",
      "review_count",
      "created_at",
    ]);

    for (let attempt = 0; attempt < 10; attempt++) {
      if (mode === "update" && targetId) {
        const { error } = await supabase
          .from("businesses")
          .update(payload)
          .eq("id", targetId);

        if (!error) return { id: targetId, error: null };

        const missingCol = extractMissingColumnName(error.message);
        if (missingCol && optionalStrippable.has(missingCol)) {
          delete payload[missingCol];
          if (missingCol === "kelurahan" && "full_address" in payload) {
            payload.full_address = buildAddressWithKelurahanFallback(
              cleanAlamat,
              cleanKelurahan
            );
          }
          continue;
        }
        return { error };
      }

      const { data, error } = await supabase
        .from("businesses")
        .insert([payload])
        .select("id")
        .single();

      if (!error) return { id: data?.id, error: null };

      const missingCol = extractMissingColumnName(error.message);
      if (missingCol && optionalStrippable.has(missingCol)) {
        delete payload[missingCol];
        if (missingCol === "kelurahan" && "full_address" in payload) {
          payload.full_address = buildAddressWithKelurahanFallback(
            cleanAlamat,
            cleanKelurahan
          );
        }
        continue;
      }

      // If row-level security allows INSERT but blocks SELECT on pending rows
      if (error.code === "PGRST116" || error.code === "42501") {
        const clientUuid =
          typeof crypto !== "undefined" &&
          typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : undefined;
        const plainPayload = clientUuid
          ? { id: clientUuid, ...payload }
          : payload;
        const retryPlain = await supabase
          .from("businesses")
          .insert([plainPayload]);
        if (!retryPlain.error) {
          return { id: clientUuid, error: null };
        }
      }

      return { error };
    }

    return { error: new Error("Gagal menyesuaikan kolom database.") };
  };

  const handleNextStep = () => {
    const missing: string[] = [];
    if (!formData.registrantName.trim()) missing.push("Nama Pendaftar / Pemilik");
    if (!formData.registrantPhone.trim()) missing.push("No HP Pendaftar");
    if (!formData.address.trim()) missing.push("Alamat Rumah (Sesuai KTP)");

    if (missing.length > 0) {
      setNotification({
        type: "error",
        message: `Mohon lengkapi data wajib terlebih dahulu: ${missing.join(", ")}.`,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setNotification(null);
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    if (id && !isAdmin && !isBusinessOwnedByDevice(id)) {
      setAccessDenied(true);
      return;
    }

    const missingStep1: string[] = [];
    if (!formData.registrantName.trim()) missingStep1.push("Nama Pendaftar");
    if (!formData.registrantPhone.trim()) missingStep1.push("No HP Pendaftar");
    if (!formData.address.trim()) missingStep1.push("Alamat Rumah");

    if (missingStep1.length > 0) {
      setStep(1);
      setNotification({
        type: "error",
        message: `Mohon lengkapi data pendaftar: ${missingStep1.join(", ")}.`,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const missingStep2: string[] = [];
    if (!formData.name.trim()) missingStep2.push("Nama Usaha / Jasa");
    if (!formData.description.trim()) missingStep2.push("Deskripsi Usaha");
    if (!formData.whatsapp.trim()) missingStep2.push("Nomor WhatsApp Usaha");

    if (missingStep2.length > 0) {
      setNotification({
        type: "error",
        message: `Mohon lengkapi info usaha: ${missingStep2.join(", ")}.`,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setLoading(true);
    setNotification(null);
    try {
      let finalPhotoURL = normalizeImageUrl(formData.photoURL);

      if (imageFile) {
        setIsUploading(true);
        const uploadedURL = await uploadImage(imageFile);
        if (uploadedURL) {
          finalPhotoURL = uploadedURL;
        }
        setIsUploading(false);
      }

      const cleanKelurahan = formData.kelurahan.trim();
      const cleanAlamat = stripKelurahanSuffix(
        formData.alamat.trim() || formData.address.trim()
      );
      const selectedCategory =
        formData.category.trim() || categories[0] || CATEGORIES[0];

      const cleanLinkMaps = extractCleanMapsUrl(formData.linkMaps);
      const parsedCoords = parseLatLngFromMaps(
        resolvedMapsUrl || cleanLinkMaps
      );

      const businessData: any = {
        name: formData.name.trim(),
        category: selectedCategory,
        description: formData.description.trim(),
        whatsapp: formData.whatsapp.trim(),
        price: formData.price,
        owner_id: user?.id || null,
        registrant_name: formData.registrantName.trim(),
        registrant_phone: formData.registrantPhone.trim(),
        rt: formData.rt.trim() || "00",
        rw: formData.rw.trim() || "00",
        address: formData.address.trim(),
        full_address: cleanAlamat,
        kelurahan: cleanKelurahan,
        patokan: formData.patokan.trim(),
        jam_buka: formData.jamBuka || "08:00",
        jam_tutup: formData.jamTutup || "20:00",
        link_maps: cleanLinkMaps,
        latitude: parsedCoords ? parsedCoords.latitude : null,
        longitude: parsedCoords ? parsedCoords.longitude : null,
        updated_at: new Date().toISOString(),
        photo_url: finalPhotoURL || "",
      };

      if (!id) {
        businessData.status = isAdmin ? "active" : "pending";
      } else if (!isAdmin && originalStatus === "rejected") {
        businessData.status = "pending";
        businessData.rejection_reason = null;
      }

      if (id) {
        const { error } = await saveBusinessWithSchemaFallback(
          "update",
          businessData,
          cleanAlamat,
          cleanKelurahan,
          id
        );

        if (error) {
          console.error("Update error detail:", error);
          throw error;
        }

        if (isAdmin) {
          try {
            const raw = localStorage.getItem("bizga_admin_notif_state");
            const parsed = raw ? JSON.parse(raw) : {};
            const nextState = {
              readBusinessUpdates: {
                ...(parsed.readBusinessUpdates || {}),
                [id]: businessData.updated_at,
              },
              readReviewIds: parsed.readReviewIds || {},
            };
            localStorage.setItem(
              "bizga_admin_notif_state",
              JSON.stringify(nextState)
            );
          } catch {
            // ignore storage errors
          }
        }

        setNotification({
          type: "success",
          message:
            !isAdmin && originalStatus === "rejected"
              ? "Perbaikan data berhasil dikirim! Menunggu peninjauan ulang Admin Bizga."
              : "Berhasil memperbarui data katalog!",
        });
      } else {
        businessData.rating = 5;
        businessData.review_count = 0;
        businessData.created_at = new Date().toISOString();

        const { id: newBusinessId, error } =
          await saveBusinessWithSchemaFallback(
            "insert",
            businessData,
            cleanAlamat,
            cleanKelurahan
          );

        if (error) {
          console.error("Insert error detail:", error);
          throw error;
        }

        if (!isAdmin && newBusinessId) {
          addDeviceRegisteredId(newBusinessId);
        }

        setNotification({
          type: "success",
          message: isAdmin
            ? "Berhasil menambahkan usaha ke katalog!"
            : "Pendaftaran berhasil dikirim! Menunggu persetujuan Admin & pembayaran platform.",
        });
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
      setTimeout(() => navigate(user ? dashboardPath : "/riwayat"), 1500);
    } catch (err: any) {
      console.error(err);
      const errorMessage =
        err instanceof Error
          ? err.message
          : err?.message || JSON.stringify(err);

      setNotification({
        type: "error",
        message: `Gagal menyimpan usaha: ${errorMessage}`,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setIsUploading(false);
      setLoading(false);
    }
  };

  const normalizedUrlPreview = normalizeImageUrl(formData.photoURL);
  const previewSrc = imagePreview || normalizedUrlPreview;
  const detectedCoords = parseLatLngFromMaps(
    resolvedMapsUrl || formData.linkMaps
  );
  const mapPreviewUrl = buildGoogleMapsEmbedUrl({
    linkMaps: formData.linkMaps,
    resolvedMapsUrl,
    latitude: detectedCoords?.latitude ?? null,
    longitude: detectedCoords?.longitude ?? null,
    name: formData.name,
    alamat: formData.alamat,
    kelurahan: formData.kelurahan,
    rt: formData.rt,
    rw: formData.rw,
  });

  if (accessDenied) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-[#FFFEFC] rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/20 p-8 sm:p-10 text-center shadow-[0_14px_40px_rgba(34,5,16,0.06)] space-y-4">
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#FCF1F1] border border-[#F7DADA] flex items-center justify-center text-[#992222]">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F]">
            Privasi Perangkat
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1518]">
            Akses Tidak Diizinkan
          </h1>
          <p className="text-sm text-[#685A60] leading-relaxed">
            Data pendaftaran usaha ini hanya dapat dilihat atau diubah dari
            perangkat (gadget) yang digunakan saat mendaftar, atau melalui akun
            Admin Bizga.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/riwayat")}
              className="px-6 py-2.5 bg-[#5E0D2B] text-[#F8F4EE] text-xs font-semibold rounded-lg hover:bg-[#3D071B] transition-colors cursor-pointer"
            >
              Ke Riwayat Saya
            </button>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="px-6 py-2.5 bg-[#F8F4EE] border border-[#DFD5C8] text-[#46393E] text-xs font-semibold rounded-lg hover:border-[#C59B52] transition-colors cursor-pointer"
            >
              Kembali ke Beranda
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-8 sm:mb-10 text-center relative">
        <button
          onClick={() => navigate(user ? dashboardPath : "/")}
          className="absolute left-0 top-0 p-2 rounded-lg text-[#685A60] hover:text-[#5E0D2B] hover:bg-white transition-colors cursor-pointer"
          aria-label="Kembali"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {!id && (
          <div className="mb-6 p-4 bg-[#FBF7EF] text-[#3D071B] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#E1C89B]">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 bg-white rounded-lg border border-[#DFD5C8] flex items-center justify-center flex-shrink-0 text-[#9E732F]">
                <Phone className="w-5 h-5" />
              </div>
              <div className="text-left text-sm">
                <p className="font-semibold text-[#1C1518] mb-0.5">
                  Ada pertanyaan tentang pendaftaran?
                </p>
                <p className="text-[#685A60]">
                  Tim admin kami siap membantu. No. WA Admin:{" "}
                  <strong className="text-[#5E0D2B] tabular-nums">
                    {displayWhatsapp}
                  </strong>
                </p>
              </div>
            </div>
            <a
              href={`https://wa.me/${waMeNumber}?text=${encodeURIComponent(
                "Halo Admin Bizga, saya ingin bertanya mengenai pendaftaran usaha di Katalog Duren Sawit."
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#D97706] hover:bg-[#B45309] text-white rounded-lg text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Hubungi WA</span>
            </a>
          </div>
        )}

        <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-1.5">
          {isAdmin ? "Admin Portal" : "Pendaftaran Usaha"}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1518]">
          {id ? "Edit Data Usaha" : "Daftarkan Usaha Baru"}
        </h1>
        <p className="text-sm text-[#685A60] mt-2">
          {id
            ? "Perbarui informasi bisnis Anda di katalog."
            : !isAdmin
            ? "Daftarkan usaha Anda untuk ditinjau Admin Bizga sebelum pembayaran & penayangan."
            : "Tambahkan data usaha lengkap dengan kelurahan, foto HD, dan titik Google Maps."}
        </p>
      </div>

      <div className="bg-[#FFFEFC] rounded-xl shadow-[0_16px_44px_rgba(34,5,16,0.07)] border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 overflow-hidden">
        {/* Progress Bar */}
        <div className="bg-[#EFE8DD] h-1.5 w-full flex">
          <div
            className={`transition-all duration-500 h-full bg-[#5E0D2B] ${
              step === 1 ? "w-1/2" : "w-full"
            }`}
          ></div>
        </div>

        <div className="p-6 md:p-8">
          <AnimatePresence>
            {notification && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className={cn(
                  "mb-6 p-4 rounded-xl text-xs font-semibold flex items-center gap-2 border whitespace-pre-line",
                  notification.type === "success"
                    ? "bg-[#EEF7F2] text-[#125238] border-[#B2DEC6]"
                    : "bg-[#FDF2F2] text-[#A92828] border-[#FADDDD]"
                )}
              >
                {notification.type === "success" ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notification.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Nama Pendaftar / Pemilik <span className="text-[#B8175A]">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Budi Santoso"
                      value={formData.registrantName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          registrantName: e.target.value,
                        })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm text-[#1C1518]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      No HP Pendaftar <span className="text-[#B8175A]">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: 081234567890"
                      value={formData.registrantPhone}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          registrantPhone: e.target.value,
                        })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm text-[#1C1518]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#5A4C52]">
                    Alamat Rumah (Sesuai KTP) <span className="text-[#B8175A]">*</span>
                  </label>
                  <div className="relative">
                    <MapIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                    <input
                      type="text"
                      placeholder="Contoh: Jl. Duren Sawit Raya No 12"
                      value={formData.address}
                      onChange={(e) =>
                        setFormData({ ...formData, address: e.target.value })
                      }
                      className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Kelurahan
                    </label>
                    <select
                      value={formData.kelurahan}
                      onChange={(e) =>
                        setFormData({ ...formData, kelurahan: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm cursor-pointer text-[#1C1518]"
                    >
                      {DUREN_SAWIT_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      RT
                    </label>
                    <input
                      type="text"
                      value={formData.rt}
                      onChange={(e) =>
                        setFormData({ ...formData, rt: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-center font-semibold text-sm text-[#1C1518] focus:outline-none focus:border-[#5E0D2B]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      RW
                    </label>
                    <input
                      type="text"
                      value={formData.rw}
                      onChange={(e) =>
                        setFormData({ ...formData, rw: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-center font-semibold text-sm text-[#1C1518] focus:outline-none focus:border-[#5E0D2B]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleNextStep}
                  className="w-full py-3.5 bg-[#5E0D2B] text-[#F8F4EE] font-semibold text-sm rounded-lg border border-[#C59B52]/30 shadow-[0_6px_18px_rgba(34,5,16,0.18)] hover:bg-[#3D071B] transition-all flex items-center justify-center gap-2 mt-6 cursor-pointer"
                >
                  Selanjutnya (Info Usaha)
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Nama Usaha / Jasa <span className="text-[#B8175A]">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Warung Nasi Uduk Mba Siti"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm text-[#1C1518]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Kategori
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) =>
                        setFormData({ ...formData, category: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm appearance-none cursor-pointer text-[#1C1518]"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#5A4C52]">
                    Deskripsi Usaha (Apa yang Anda Jual?) <span className="text-[#B8175A]">*</span>
                  </label>
                  <textarea
                    placeholder="Tulis produk, jasa, dan keunggulan usaha Anda untuk menarik pembeli tetangga..."
                    rows={4}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                  />
                </div>

                {/* Lokasi Usaha: Kelurahan + Alamat + Patokan */}
                <div className="bg-[#F8F4EE] border border-[#DFD5C8] rounded-xl p-4 md:p-5 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5E0D2B]">
                    <MapPin className="w-4 h-4 text-[#9E732F]" />
                    <span>Lokasi Tempat Usaha</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#5A4C52]">
                        Kelurahan (Kec. Duren Sawit)
                      </label>
                      <select
                        value={formData.kelurahan}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            kelurahan: e.target.value,
                          })
                        }
                        className="w-full px-4 py-3 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm cursor-pointer text-[#1C1518]"
                      >
                        {DUREN_SAWIT_AREAS.map((area) => (
                          <option key={area} value={area}>
                            Kel. {area}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#5A4C52]">
                        Patokan Usaha
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: Samping Toko Plastik / Depan Masjid"
                        value={formData.patokan}
                        onChange={(e) =>
                          setFormData({ ...formData, patokan: e.target.value })
                        }
                        className="w-full px-4 py-3 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Alamat Lengkap Tempat Usaha / Jualan
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Jl. Pahlawan Revolusi No. 15"
                      value={formData.alamat}
                      onChange={(e) =>
                        setFormData({ ...formData, alamat: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Link Google Maps Usaha
                    </label>
                    <div className="relative">
                      <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                      <input
                        type="text"
                        placeholder="Tempel link Google Maps (https://maps.app.goo.gl/... atau https://maps.google.com/...)"
                        value={formData.linkMaps}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            linkMaps: e.target.value,
                          })
                        }
                        className="w-full pl-11 pr-4 py-3 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                      />
                    </div>
                    <p className="text-[11px] text-[#685A60] flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        Titik peta pada halaman detail usaha otomatis mengikuti
                        lokasi Google Maps di bawah ini:
                      </span>
                      {detectedCoords && (
                        <span className="text-[#13573B] font-semibold tabular-nums">
                          Pin akurat ({detectedCoords.latitude.toFixed(5)},{" "}
                          {detectedCoords.longitude.toFixed(5)})
                        </span>
                      )}
                    </p>
                    <div className="w-full h-48 rounded-lg overflow-hidden border border-[#DFD5C8] bg-[#FFFEFC]">
                      <iframe
                        key={mapPreviewUrl}
                        title="Preview Titik Google Maps"
                        src={mapPreviewUrl}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        className="w-full h-full border-0"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Harga Termurah (Rp)
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#685A60] font-semibold text-sm">
                        Rp
                      </span>
                      <input
                        type="text"
                        placeholder="10.000"
                        value={formData.minPrice}
                        onChange={handleMinPriceChange}
                        className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm tabular-nums text-[#1C1518]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Harga Terbesar (Rp)
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#685A60] font-semibold text-sm">
                        Rp
                      </span>
                      <input
                        type="text"
                        placeholder="50.000"
                        value={formData.maxPrice}
                        onChange={handleMaxPriceChange}
                        className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm tabular-nums text-[#1C1518]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Nomor WhatsApp Usaha <span className="text-[#B8175A]">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="628123456789"
                      value={formData.whatsapp}
                      onChange={(e) =>
                        setFormData({ ...formData, whatsapp: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-semibold text-sm tabular-nums text-[#1C1518]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Jam Buka
                    </label>
                    <div className="relative">
                      <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                      <input
                        type="time"
                        value={formData.jamBuka}
                        onChange={(e) =>
                          setFormData({ ...formData, jamBuka: e.target.value })
                        }
                        className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg font-semibold text-sm text-[#1C1518] focus:outline-none focus:border-[#5E0D2B]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#5A4C52]">
                      Jam Tutup
                    </label>
                    <div className="relative">
                      <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                      <input
                        type="time"
                        value={formData.jamTutup}
                        onChange={(e) =>
                          setFormData({ ...formData, jamTutup: e.target.value })
                        }
                        className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg font-semibold text-sm text-[#1C1518] focus:outline-none focus:border-[#5E0D2B]"
                      />
                    </div>
                  </div>
                </div>

                {/* Foto Produk: Drag & Drop + Paste Link */}
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-[#5A4C52]">
                    Foto Produk / Usaha
                  </label>
                  <div className="flex flex-col md:flex-row gap-5 items-stretch">
                    <div className="flex-1 space-y-3">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          document.getElementById("imageInput")?.click()
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            document.getElementById("imageInput")?.click();
                          }
                        }}
                        onDragEnter={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsDraggingPhoto(true);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!isDraggingPhoto) setIsDraggingPhoto(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (
                            !e.currentTarget.contains(
                              e.relatedTarget as Node | null
                            )
                          ) {
                            setIsDraggingPhoto(false);
                          }
                        }}
                        onDrop={handleDrop}
                        className={cn(
                          "relative group cursor-pointer border-2 border-dashed rounded-xl p-7 transition-all text-center select-none",
                          isDraggingPhoto
                            ? "border-[#5E0D2B] bg-[#F5E8EC]/50 scale-[1.01]"
                            : "border-[#DFD5C8] bg-[#F8F4EE] hover:border-[#C59B52] hover:bg-[#FFFEFC]"
                        )}
                      >
                        <input
                          id="imageInput"
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-2 pointer-events-none">
                          {isDraggingPhoto ? (
                            <UploadIcon className="w-8 h-8 text-[#5E0D2B] animate-bounce" />
                          ) : (
                            <ImageIcon className="w-8 h-8 text-[#9E732F] group-hover:text-[#5E0D2B] transition-colors" />
                          )}
                          <p className="text-sm font-semibold text-[#1C1518] group-hover:text-[#5E0D2B]">
                            {isDraggingPhoto
                              ? "Lepaskan foto di sini..."
                              : imageFile
                              ? `File dipilih: ${imageFile.name}`
                              : "Klik atau Seret Foto ke sini"}
                          </p>
                          <p className="text-[11px] text-[#685A60]">
                            Ditampilkan dalam kualitas HD · Format JPG, PNG,
                            WEBP (maks. 10 MB)
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="relative">
                          <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                          <input
                            type="text"
                            placeholder="Atau tempel URL / Link Gambar (termasuk link Google Drive)..."
                            value={formData.photoURL}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setFormData({ ...formData, photoURL: nextVal });
                              setPhotoLoadError(false);
                              if (nextVal.trim()) {
                                setImageFile(null);
                                setImagePreview(null);
                              }
                            }}
                            onBlur={(e) => {
                              const normalized = normalizeImageUrl(
                                e.target.value
                              );
                              if (normalized !== formData.photoURL) {
                                setFormData((prev) => ({
                                  ...prev,
                                  photoURL: normalized,
                                }));
                              }
                            }}
                            className="w-full pl-11 pr-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] font-medium text-sm text-[#1C1518]"
                          />
                        </div>
                      </div>
                    </div>

                    {previewSrc && (
                      <div className="w-full md:w-44 rounded-xl border border-[#DFD5C8] bg-[#F8F4EE] overflow-hidden shrink-0 flex flex-col">
                        <div className="relative h-36 bg-[#FFFEFC] flex items-center justify-center overflow-hidden">
                          {photoLoadError ? (
                            <div className="p-3 text-center space-y-1">
                              <AlertCircle className="w-5 h-5 text-[#A92828] mx-auto" />
                              <p className="text-[10px] font-semibold text-[#A92828] leading-snug">
                                Gambar dari link gagal dimuat. Pastikan link
                                publik mengarah ke gambar.
                              </p>
                            </div>
                          ) : (
                            <img
                              key={previewSrc}
                              src={previewSrc}
                              alt="Preview Foto Usaha"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                              onLoad={() => setPhotoLoadError(false)}
                              onError={() => setPhotoLoadError(true)}
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setImageFile(null);
                            setImagePreview(null);
                            setPhotoLoadError(false);
                            setFormData((prev) => ({ ...prev, photoURL: "" }));
                          }}
                          className="w-full py-2 text-[11px] font-semibold text-[#A92828] bg-[#FDF2F2] hover:bg-[#FADDDD] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Hapus Foto
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotification(null);
                      setStep(1);
                    }}
                    className="py-3.5 px-6 bg-[#F8F4EE] border border-[#DFD5C8] text-[#5A4C52] font-semibold text-sm rounded-lg hover:border-[#C59B52] transition-colors cursor-pointer"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={loading || isUploading}
                    className="flex-1 py-3.5 px-6 bg-[#5E0D2B] text-[#F8F4EE] font-semibold text-sm rounded-lg border border-[#C59B52]/30 shadow-[0_6px_18px_rgba(34,5,16,0.18)] hover:bg-[#3D071B] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {loading || isUploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4 text-[#EAD6AE]" />
                    )}
                    <span>
                      {isUploading
                        ? "Mengupload Foto HD..."
                        : loading
                        ? "Menyimpan Data..."
                        : id
                        ? "Simpan Perubahan"
                        : isAdmin
                        ? "Publish Katalog Sekarang"
                        : "Kirim Pendaftaran Usaha"}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
