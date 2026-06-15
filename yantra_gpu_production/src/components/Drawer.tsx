interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
  title?: string;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  children,
  size = "md",
  title,
}) => {
  const widthClass =
    size === "sm" ? "w-1/4" : size === "lg" ? "w-2/3" : "w-1/3";

  return (
    <div
      className={`fixed top-0 right-0 h-full transform transition-transform duration-300 ${
        isOpen ? "translate-x-0" : "translate-x-full"
      } ${widthClass} flex flex-col z-50`}
    >
      {/* Drawer panel with gradient */}
      <div className="flex flex-col h-full bg-gradient-to-br from-indigo-200 via-purple-200 to-pink-200 shadow-xl rounded-l-lg overflow-hidden">
        {/* Close button */}
        <div className="flex justify-between px-4 py-1 align-center">
          <h4 className="text-lg font-medium">{title || "Drawer Title"}</h4>

          <button
            onClick={onClose}
            className="text-red-500 hover:text-red-400 font-bold text-lg"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 bg-white/90 ">
          {children}
        </div>
      </div>
    </div>
  );
};
