"use client";

import { useState } from "react";

export function PhotoView({ id, alt }: { id: string | null; alt: string }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!id) return <p className="muted">No photo</p>;
  if (failed) return <p className="muted">Photo couldn't be shown.</p>;
  return (
    <>
      <button type="button" className="photo-frame" onClick={() => setOpen(true)}>
        <img src={`/api/photos/${id}`} alt={alt} onError={() => setFailed(true)} />
      </button>
      {open ? (
        <div className="lightbox" role="dialog" aria-label={alt} onClick={() => setOpen(false)}>
          <img src={`/api/photos/${id}`} alt={alt} />
          <button type="button" className="btn btn-secondary">Close</button>
        </div>
      ) : null}
    </>
  );
}
