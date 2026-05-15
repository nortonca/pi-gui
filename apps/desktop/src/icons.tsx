import {
  Archive,
  ArchiveRestore,
  ArrowUp,
  Blocks,
  Box,
  Brain,
  ChevronDown,
  ChevronRight,
  CircleGauge,
  Copy,
  File,
  FileDiff,
  Folder,
  GitBranch,
  GripVertical,
  Maximize2,
  Minimize2,
  PanelLeft,
  Pi,
  Plus,
  RefreshCcw,
  Settings,
  Sparkles,
  Square,
  Terminal,
  Workflow,
  X,
  type LucideProps,
} from "lucide-react";

type IconProps = Omit<LucideProps, "aria-hidden">;

const sharedIconProps = {
  "aria-hidden": true,
  focusable: false,
  strokeWidth: 1.75,
} satisfies LucideProps;

function withIconDefaults(props: IconProps): LucideProps {
  return {
    ...sharedIconProps,
    ...props,
  };
}

export function PlusIcon(props: IconProps) {
  return <Plus {...withIconDefaults(props)} />;
}

export function TerminalIcon(props: IconProps) {
  return <Terminal {...withIconDefaults(props)} />;
}

export function SidebarToggleIcon(props: IconProps) {
  return <PanelLeft {...withIconDefaults(props)} />;
}

export function MaximizeIcon(props: IconProps) {
  return <Maximize2 {...withIconDefaults(props)} />;
}

export function MinimizeIcon(props: IconProps) {
  return <Minimize2 {...withIconDefaults(props)} />;
}

export function CloseIcon(props: IconProps) {
  return <X {...withIconDefaults(props)} />;
}

export function ArrowUpIcon(props: IconProps) {
  return <ArrowUp {...withIconDefaults(props)} />;
}

export function PiLogoMark(props: IconProps) {
  return <Pi {...withIconDefaults({ strokeWidth: 1.9, ...props })} />;
}

export function StopSquareIcon(props: IconProps) {
  return <Square {...withIconDefaults({ fill: "currentColor", strokeWidth: 0, ...props })} />;
}

export function FolderIcon(props: IconProps) {
  return <Folder {...withIconDefaults(props)} />;
}

export function FileIcon(props: IconProps) {
  return <File {...withIconDefaults(props)} />;
}

export function ArchiveIcon(props: IconProps) {
  return <Archive {...withIconDefaults(props)} />;
}

export function RestoreIcon(props: IconProps) {
  return <ArchiveRestore {...withIconDefaults(props)} />;
}

export function ChevronDownIcon(props: IconProps) {
  return <ChevronDown {...withIconDefaults(props)} />;
}

export function ChevronRightIcon(props: IconProps) {
  return <ChevronRight {...withIconDefaults(props)} />;
}

export function CopyIcon(props: IconProps) {
  return <Copy {...withIconDefaults(props)} />;
}

export function SparkIcon(props: IconProps) {
  return <Sparkles {...withIconDefaults(props)} />;
}

export function PiGlyphIcon(props: IconProps) {
  return <Pi {...withIconDefaults(props)} />;
}

export function SettingsIcon(props: IconProps) {
  return <Settings {...withIconDefaults(props)} />;
}

export function ModelIcon(props: IconProps) {
  return <Box {...withIconDefaults(props)} />;
}

export function ReasoningIcon(props: IconProps) {
  return <Brain {...withIconDefaults(props)} />;
}

export function StatusIcon(props: IconProps) {
  return <CircleGauge {...withIconDefaults(props)} />;
}

export function SkillIcon(props: IconProps) {
  return <Blocks {...withIconDefaults(props)} />;
}

export function ExtensionIcon(props: IconProps) {
  return <Workflow {...withIconDefaults(props)} />;
}

export function RefreshIcon(props: IconProps) {
  return <RefreshCcw {...withIconDefaults(props)} />;
}

export function WorktreeIcon(props: IconProps) {
  return <GitBranch {...withIconDefaults(props)} />;
}

export function GripIcon(props: IconProps) {
  return <GripVertical {...withIconDefaults(props)} />;
}

export function DiffIcon(props: IconProps) {
  return <FileDiff {...withIconDefaults(props)} />;
}
