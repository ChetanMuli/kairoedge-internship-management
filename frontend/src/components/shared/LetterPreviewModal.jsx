import React, { useEffect } from 'react';
import { Download } from 'lucide-react';
import { LoadingSpinner, Modal } from '../ui/Components';

export default function LetterPreviewModal({
  open,
  title,
  subtitle,
  previewUrl,
  loading,
  error,
  onClose,
  onDownload,
}) {
  useEffect(() => {
    return () => {
      if (previewUrl) window.URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title || 'Official Letter Preview'}
      subtitle={subtitle || 'KairoEdge Technologies Private Limited — Official Letterhead'}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {loading ? (
          <LoadingSpinner label="Rendering official letter preview..." />
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {error}
          </div>
        ) : previewUrl ? (
          <iframe
            src={previewUrl}
            title={title || 'Letter Preview'}
            className="w-full h-[70vh] rounded-xl border border-blue-600/15 bg-slate-100"
          />
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-blue-600/10">
          <button type="button" onClick={onClose} className="kairo-btn-secondary text-xs">
            Close
          </button>
          {onDownload && !loading && !error && (
            <button type="button" onClick={onDownload} className="kairo-btn-primary text-xs">
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
