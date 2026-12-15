import {
  Activity,
  CheckSquare,
  Layers2,
  ScanSearch,
  type LucideProps,
} from "lucide-react";

export type PageKey = "studio" | "reference" | "library" | "review";
export type IconName = "layout" | "scan" | "layers" | "check";

const icons = {
  layout: Activity,
  scan: ScanSearch,
  layers: Layers2,
  check: CheckSquare,
} as const;

export function StatusIcon({
  icon,
  ...props
}: { icon: IconName } & LucideProps) {
  const Component = icons[icon];
  return <Component {...props} />;
}
