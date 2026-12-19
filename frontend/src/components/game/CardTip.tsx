import type { ComponentProps } from "react";
import { CardFace } from "@/components/asset/AssetParts";
import { Tip } from "./Tip";

// One portal for the translated illustration and the explanation. The trigger
// keeps its existing click target, even inside a scrolling hand or a picker.
export function CardTip({
  slot,
  ...props
}: Omit<ComponentProps<typeof Tip>, "preview"> & { slot: string }) {
  return <Tip {...props} preview={<CardFace slot={slot} className="art-preview-face" />} />;
}
