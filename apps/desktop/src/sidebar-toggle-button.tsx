import { SidebarToggleIcon } from "./icons";

interface SidebarToggleButtonProps {
  readonly collapsed: boolean;
  readonly shortcutLabel: string;
  readonly onToggle: () => void;
}

export function SidebarToggleButton({ collapsed, shortcutLabel, onToggle }: SidebarToggleButtonProps) {
  const label = collapsed ? "Open sidebar" : "Close sidebar";
  return (
    <div className={`shortcut-tooltip-wrap sidebar-toggle ${collapsed ? "sidebar-toggle--collapsed" : ""}`}>
      <button
        aria-label={label}
        aria-pressed={!collapsed}
        className="icon-button sidebar-toggle__button"
        data-testid="sidebar-toggle"
        type="button"
        onClick={onToggle}
      >
        <SidebarToggleIcon />
      </button>
      <span className="shortcut-tooltip sidebar-toggle__tooltip" role="tooltip">
        <span>{label}</span>
        <kbd>{shortcutLabel}</kbd>
      </span>
    </div>
  );
}
