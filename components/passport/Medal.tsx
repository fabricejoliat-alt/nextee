import { Award } from "lucide-react";
import type { Level } from "@/lib/juniorPassport";

const colors: Record<Level, string> = {
  Bronze: "#a3572f",
  Argent: "#617278",
  Or: "#9a7311",
};

export default function Medal({ level }: { level: Level }) {
  return <Award size={20} color={colors[level]} aria-hidden="true" />;
}
