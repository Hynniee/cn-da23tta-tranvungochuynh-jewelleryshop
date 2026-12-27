export const journalCover = (value?: string) =>
  value?.startsWith("/api/uploads/covers/")
    ? value
    : "/editorial/" +
      (value || "atelier") +
      (value?.startsWith("discover-") ? ".webp" : ".jpg");
