interface PreviewDialogProps {
  fileUrl: string | null;
  onClose: () => void;
}

export const PreviewDialog: React.FC<PreviewDialogProps> = ({ fileUrl, onClose }) => {
  if (!fileUrl) return null;

  const isImage = fileUrl.match(/\.(jpeg|jpg|png|gif|webp)$/i);
  const isPDF = fileUrl.match(/\.pdf$/i);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 backdrop-blur-xs">
      <div className="bg-white rounded-lg overflow-hidden max-w-6xl w-full relative text-right ">
        <button
          onClick={onClose}
          className="absolute top-0 right-0 text-red-500 hover:text-red-400 font-bold text-2xl"
        >
          ✕
        </button>

        <div className="border border-amber-500 border-dashed rounded-lg p-2 m-2 flex items-center justify-center bg-gray-50">
          {isImage && (
            <img
              src={fileUrl}
              alt="Preview"
              className="w-full h-auto object-contain max-h-[80vh] mx-auto"
            />
          )}
          {isPDF && (
            <iframe
              src={fileUrl}
              className="w-full h-[80vh] border-none "
              title="PDF Preview"
            />
          )}
        </div>
      </div>
    </div>
  );
};