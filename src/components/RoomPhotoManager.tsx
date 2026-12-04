"use client";

import { useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, Save, X } from "lucide-react";

export default function RoomPhotoManager({ base, roomTypeId, initialImages, onSaved }: { base: string; roomTypeId: string; initialImages: string[]; onSaved: (images: string[]) => void }) {
  const [images, setImages] = useState(initialImages);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length || uploading) return;
    setError(""); setNotice("");
    const selected = Array.from(files);
    if (images.length + selected.length > 20) { setError("A room category can have up to 20 photos."); return; }
    const invalid = selected.find(file => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024);
    if (invalid) { setError("Choose JPEG, PNG or WebP images. Each file must be 5 MB or smaller."); return; }
    setUploading(true);
    try {
      for (const file of selected) {
        const form = new FormData(); form.append("file", file);
        const response = await fetch(`${base}/room-images`, { method: "POST", body: form });
        const body = await response.json() as { url?: string; error?: { message?: string } };
        if (!response.ok || !body.url) throw new Error(body.error?.message || "An image could not be uploaded.");
        setImages(current => [...current, body.url!]);
      }
      setNotice(`${selected.length} photo${selected.length === 1 ? "" : "s"} uploaded. Save the gallery to publish the changes.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Image upload failed."); }
    finally { setUploading(false); }
  }

  async function save() {
    if (saving || uploading) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/room-types/${encodeURIComponent(roomTypeId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ images }) });
      const body = await response.json() as { data?: { images?: string[] }; error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "The gallery could not be saved.");
      const saved = body.data?.images ?? images;
      setImages(saved); onSaved(saved); setNotice("Room gallery saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The gallery could not be saved."); }
    finally { setSaving(false); }
  }

  return <div className="mt-4 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-[var(--muted)]">{images.length} of 20 photos</p><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)]"><ImagePlus size={14}/>{uploading ? "Uploading…" : "Add photos"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading || images.length >= 20} className="sr-only" onChange={event => { void upload(event.target.files); event.currentTarget.value = ""; }}/></label></div>
    {images.length > 0 && <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{images.map((url,index)=><div key={url+index} className="relative aspect-square overflow-hidden rounded-lg border border-[var(--border)]"><Image src={url} alt={`Room photo ${index+1}`} fill unoptimized sizes="120px" className="object-cover"/><button type="button" aria-label={`Remove photo ${index+1}`} onClick={()=>setImages(current=>current.filter((_,i)=>i!==index))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/65 text-white"><X size={14}/></button></div>)}</div>}
    {error && <p role="alert" className="text-xs text-red-500">{error}</p>}{notice && <p role="status" className="text-xs text-[var(--success)]">{notice}</p>}
    <button type="button" onClick={()=>void save()} disabled={saving || uploading} className="inline-flex items-center gap-2 rounded-lg bg-[var(--action-bg)] px-3 py-2 text-xs font-semibold text-[var(--action-fg)] disabled:opacity-50">{saving?<Loader2 size={14} className="animate-spin"/>:<Save size={14}/>}Save gallery</button>
  </div>;
}
