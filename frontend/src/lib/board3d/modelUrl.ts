declare const __PORT_VERSIONS__: Readonly<Record<string, string>>;

/** Apply cache versions only at fetch time. Board layers key assets by filename. */
export function modelUrl(file: string): string {
  const version = __PORT_VERSIONS__[file];
  return `/models/${file}${version ? "?v=" + version : ""}`;
}
