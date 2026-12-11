/** The server answers an expired or used support link with this code (its words may be translated). */
export const isLinkGone = (error: { code?: string; message?: string } | null | undefined) => error?.code === "link_gone";
