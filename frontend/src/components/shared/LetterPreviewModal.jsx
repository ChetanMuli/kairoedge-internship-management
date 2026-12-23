import React, { useEffect } from 'react';
import { Download, Printer } from 'lucide-react';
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
  onDownloadManual,
  manualMode = false,
  onToggleManualMode,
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
      zIndexClass="z-[75]"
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-600/10">
          {onToggleManualMode ? (
            <div className="inline-flex rounded-xl bg-[#F4F8FD] p-1 border border-blue-600/10">
              <button
                type="button"
                onClick={() => onToggleManualMode(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  !manualMode ? 'bg-[#0062E6] text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
                }`}
              >
                With Stamp &amp; Sign
              </button>
              <button
                type="button"
                onClick={() => onToggleManualMode(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  manualMode ? 'bg-amber-600 text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
                }`}
              >
                Manual (No Stamp/Sign)
              </button>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="kairo-btn-secondary text-xs">
              Close
            </button>
            {onDownloadManual && !loading && !error && (
              <button
                type="button"
                onClick={onDownloadManual}
                className="kairo-btn-secondary text-xs"
                title="Download clean PDF without digital stamp & signatures for physical stamping/signing"
              >
                <Printer className="w-3.5 h-3.5 text-amber-600" /> Download Blank (Manual)
              </button>
            )}
            {onDownload && !loading && !error && (
              <button type="button" onClick={onDownload} className="kairo-btn-primary text-xs">
                <Download className="w-3.5 h-3.5" /> {manualMode ? 'Download Manual PDF' : 'Download PDF'}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
