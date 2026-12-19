import type { ComponentPropsWithRef } from "react";

const widths = { thin: 1, light: 1.5, regular: 2, bold: 2.5, duotone: 2, fill: 2 };
type IconProps = ComponentPropsWithRef<"svg"> & {
  size?: number | string;
  weight?: keyof typeof widths;
  mirrored?: boolean;
  alt?: string;
};

// The 24-unit drawings have a silhouette, inside strokes and solid details.
// An optional solid silhouette cuts out details that need to stay open at 14px.
export function drawIcon(outline: string, detail = "", ink = "", solid = "") {
  return function LineIcon({
    size = "1em",
    weight = "regular",
    color = "currentColor",
    mirrored,
    alt,
    ...props
  }: IconProps) {
    const heavy = weight === "fill";
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={widths[weight]}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={alt || props["aria-label"] || props["aria-labelledby"] ? undefined : true}
        {...props}
      >
        {alt && <title>{alt}</title>}
        <g transform={mirrored ? "translate(24 0) scale(-1 1)" : undefined}>
          {heavy && solid ? (
            <path d={solid} fill={color} fillRule="evenodd" stroke="none" />
          ) : (
            <>
              {outline && (
                <path
                  d={outline}
                  fill={color}
                  fillOpacity={weight === "duotone" || heavy ? 0.2 : 0}
                />
              )}
              {detail && <path d={detail} />}
              {ink && <path d={ink} fill={color} stroke="none" fillRule="evenodd" />}
            </>
          )}
        </g>
      </svg>
    );
  };
}
