"use client";

import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  FolderHeart,
  Image as ImageIcon,
  Images,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  createAdminAlbum,
  deleteAdminAlbum,
  getAdminAlbumDetail,
  getAdminAlbums,
  searchAdminGalleryPhotosForPicker,
  updateAdminAlbum,
} from "@/app/actions/albums";
import { useConfirmDialog } from "@/components/common/confirm-dialog";
import { SmoothImage } from "@/components/common/smooth-image";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-provider";
import { toGalleryThumbUrl } from "@/lib/gallery-date-groups";
import { toast } from "@/lib/toast";

interface AdminAlbumRow {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  coverPhotoId: string | null;
  coverUrl: string | null;
  published: boolean;
  sortOrder: number;
  photoCount: number;
}

interface PickerPhotoItem {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  captionAr: string | null;
  captionEn: string | null;
  createdAt: string;
}

export function AdminAlbumsPanel() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const { confirm, ConfirmDialogComponent } = useConfirmDialog();

  const [loading, setLoading] = useState(true);
  const [albums, setAlbums] = useState<AdminAlbumRow[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<AdminAlbumRow | null>(null);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descAr, setDescAr] = useState("");
  const [descEn, setDescEn] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [published, setPublished] = useState(false);
  const [coverPhotoId, setCoverPhotoId] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  const [pickerAlbum, setPickerAlbum] = useState<AdminAlbumRow | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerFromDate, setPickerFromDate] = useState("");
  const [pickerToDate, setPickerToDate] = useState("");
  const [pickerCatalog, setPickerCatalog] = useState<PickerPhotoItem[]>([]);
  const [pickerSelected, setPickerSelected] = useState<PickerPhotoItem[]>([]);
  const [pickerCoverId, setPickerCoverId] = useState<string | null>(null);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSaving, setPickerSaving] = useState(false);

  const refreshAlbums = useCallback(async () => {
    setLoading(true);
    const res = await getAdminAlbums();
    if (res.success && res.albums) {
      setAlbums(res.albums);
    } else if (!res.success && res.error) {
      toast.error(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void refreshAlbums();
    });
    return () => cancelAnimationFrame(id);
  }, [refreshAlbums]);

  const openCreateModal = () => {
    setEditingAlbum(null);
    setNameAr("");
    setNameEn("");
    setDescAr("");
    setDescEn("");
    setSortOrder("0");
    setPublished(false);
    setCoverPhotoId(null);
    setFormOpen(true);
  };

  const openEditModal = (album: AdminAlbumRow) => {
    setEditingAlbum(album);
    setNameAr(album.nameAr);
    setNameEn(album.nameEn ?? "");
    setDescAr(album.descriptionAr ?? "");
    setDescEn(album.descriptionEn ?? "");
    setSortOrder(String(album.sortOrder));
    setPublished(album.published);
    setCoverPhotoId(album.coverPhotoId);
    setFormOpen(true);
  };

  const handleSaveAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForm(true);
    const parsedOrder = Number.parseInt(sortOrder || "0", 10);
    const payload = {
      nameAr,
      nameEn: nameEn.trim() || null,
      descriptionAr: descAr.trim() || null,
      descriptionEn: descEn.trim() || null,
      sortOrder: Number.isFinite(parsedOrder) ? parsedOrder : 0,
      published,
      coverPhotoId,
    };

    const res = editingAlbum
      ? await updateAdminAlbum(editingAlbum.id, payload)
      : await createAdminAlbum(payload);

    setSavingForm(false);
    if (!res.success) {
      toast.error(res.error || (isAr ? "فشل حفظ الألبوم" : "Failed to save album"));
      return;
    }

    toast.success(
      isAr
        ? editingAlbum
          ? "تم تحديث الألبوم"
          : "تم إنشاء الألبوم"
        : editingAlbum
          ? "Album updated"
          : "Album created",
    );
    setFormOpen(false);
    await refreshAlbums();
  };

  const handleTogglePublished = async (album: AdminAlbumRow) => {
    const res = await updateAdminAlbum(album.id, { published: !album.published });
    if (!res.success) {
      toast.error(res.error || (isAr ? "فشل تحديث الحالة" : "Failed to update status"));
      return;
    }
    toast.success(
      album.published
        ? isAr
          ? "تم تحويل الألبوم لمسودة"
          : "Album moved to drafts"
        : isAr
          ? "تم نشر الألبوم"
          : "Album published",
    );
    await refreshAlbums();
  };

  const handleDeleteAlbum = async (album: AdminAlbumRow) => {
    const ok = await confirm({
      title: t("gallery.adminAlbums.deleteTitle"),
      description: t("gallery.adminAlbums.deleteDesc"),
      confirmText: t("gallery.adminAlbums.deleteTitle"),
      cancelText: isAr ? "إلغاء" : "Cancel",
      variant: "destructive",
    });
    if (!ok) return;

    const res = await deleteAdminAlbum(album.id);
    if (!res.success) {
      toast.error(res.error || (isAr ? "فشل حذف الألبوم" : "Failed to delete album"));
      return;
    }
    toast.success(isAr ? "تم حذف الألبوم" : "Album deleted");
    await refreshAlbums();
  };

  const loadPickerCatalog = useCallback(
    async (searchText: string, fromDate: string, toDate: string) => {
      const res = await searchAdminGalleryPhotosForPicker({
        query: searchText || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      if (res.success) {
        setPickerCatalog(res.photos);
      }
    },
    [],
  );

  const openPhotoPicker = async (album: AdminAlbumRow) => {
    setPickerAlbum(album);
    setPickerSearch("");
    setPickerFromDate("");
    setPickerToDate("");
    setPickerLoading(true);
    const [detailRes, catalogRes] = await Promise.all([
      getAdminAlbumDetail(album.id),
      searchAdminGalleryPhotosForPicker({}),
    ]);
    setPickerLoading(false);

    if (detailRes.success && detailRes.album) {
      setPickerSelected(detailRes.album.photos);
      setPickerCoverId(detailRes.album.coverPhotoId);
    } else {
      setPickerSelected([]);
      setPickerCoverId(album.coverPhotoId);
    }
    if (catalogRes.success) {
      setPickerCatalog(catalogRes.photos);
    }
  };

  const toggleSelectPhoto = (photo: PickerPhotoItem) => {
    setPickerSelected((prev) => {
      const exists = prev.some((p) => p.id === photo.id);
      if (exists) {
        if (pickerCoverId === photo.id) setPickerCoverId(null);
        return prev.filter((p) => p.id !== photo.id);
      }
      return [...prev, photo];
    });
  };

  const moveSelected = (index: number, delta: number) => {
    setPickerSelected((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const handleSavePickerPhotos = async () => {
    if (!pickerAlbum) return;
    setPickerSaving(true);
    const photoIds = pickerSelected.map((p) => p.id);
    const validCover =
      pickerCoverId && photoIds.includes(pickerCoverId) ? pickerCoverId : null;
    const res = await updateAdminAlbum(pickerAlbum.id, {
      photoIds,
      coverPhotoId: validCover,
    });
    setPickerSaving(false);

    if (!res.success) {
      toast.error(res.error || (isAr ? "فشل حفظ صور الألبوم" : "Failed to save photos"));
      return;
    }

    toast.success(isAr ? "تم تحديث صور الألبوم" : "Album photos updated");
    setPickerAlbum(null);
    await refreshAlbums();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {t("gallery.adminAlbums.title")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("gallery.adminAlbums.draftHint")}
          </p>
        </div>
        <Button
          type="button"
          onClick={openCreateModal}
          data-testid="admin-album-create-btn"
          className="rounded-xl"
        >
          <Plus className="me-2 size-4" />
          {t("gallery.adminAlbums.createBtn")}
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-2xl border bg-muted/40" />
          ))}
        </div>
      ) : albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
          <FolderHeart className="size-10 text-muted-foreground/60" />
          <h3 className="mt-3 text-base font-semibold">
            {t("gallery.adminAlbums.emptyTitle")}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {t("gallery.adminAlbums.emptyDesc")}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((album) => {
            const title = isAr ? album.nameAr : album.nameEn || album.nameAr;
            return (
              <div
                key={album.id}
                data-testid={`admin-album-card-${album.slug}`}
                className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm"
              >
                <div className="relative aspect-[16/10] w-full bg-muted/40">
                  {album.coverUrl ? (
                    <SmoothImage
                      src={toGalleryThumbUrl(album.coverUrl, false)}
                      alt={title}
                      fill
                      sizes="(max-width: 768px) 92vw, 33vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-muted-foreground/50">
                      <ImageIcon className="size-8" />
                    </div>
                  )}
                  <span className="absolute top-2.5 start-2.5 rounded-full border border-border/60 bg-card/90 px-2.5 py-0.5 text-xs font-semibold">
                    {album.published
                      ? isAr
                        ? "منشور"
                        : "Published"
                      : t("gallery.albumDraftBadge")}
                  </span>
                  <span className="absolute bottom-2.5 end-2.5 rounded-full border border-border/60 bg-card/90 px-2.5 py-0.5 text-xs font-medium tabular-nums">
                    {album.photoCount}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div>
                    <h3 className="font-semibold line-clamp-1">{title}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">/{album.slug}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void openPhotoPicker(album)}
                      data-testid={`admin-album-photos-${album.slug}`}
                    >
                      <Images className="me-1.5 size-3.5" />
                      {t("gallery.adminAlbums.managePhotos")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openEditModal(album)}
                      data-testid={`admin-album-edit-${album.slug}`}
                    >
                      <Pencil className="me-1.5 size-3.5" />
                      {isAr ? "تعديل" : "Edit"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleTogglePublished(album)}
                      data-testid={`admin-album-toggle-publish-${album.slug}`}
                      aria-label={album.published ? "Unpublish" : "Publish"}
                    >
                      {album.published ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleDeleteAlbum(album)}
                      data-testid={`admin-album-delete-${album.slug}`}
                      aria-label={t("gallery.adminAlbums.deleteTitle")}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Album Dialog */}
      {formOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="album-form-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingAlbum
                  ? t("gallery.adminAlbums.editTitle")
                  : t("gallery.adminAlbums.createTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAlbum} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  {t("gallery.adminAlbums.nameAr")} *
                </label>
                <input
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  data-testid="album-name-ar-input"
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  {t("gallery.adminAlbums.nameEn")}
                </label>
                <input
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  data-testid="album-name-en-input"
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  {t("gallery.adminAlbums.descAr")}
                </label>
                <textarea
                  rows={2}
                  value={descAr}
                  onChange={(e) => setDescAr(e.target.value)}
                  data-testid="album-desc-ar-input"
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  {t("gallery.adminAlbums.descEn")}
                </label>
                <textarea
                  rows={2}
                  value={descEn}
                  onChange={(e) => setDescEn(e.target.value)}
                  data-testid="album-desc-en-input"
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    {t("gallery.adminAlbums.sortOrder")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    data-testid="album-sort-order-input"
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    data-testid="album-published-checkbox"
                    className="size-4 accent-primary"
                  />
                  <span>{t("gallery.adminAlbums.published")}</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  {isAr ? "إلغاء" : "Cancel"}
                </Button>
                <Button
                  type="submit"
                  disabled={savingForm}
                  data-testid="album-save-btn"
                >
                  {t("gallery.adminAlbums.saveBtn")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Multi-Select & Reorder Photos Picker */}
      {pickerAlbum ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-card shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold">
                  {t("gallery.adminAlbums.pickerTitle")}
                </h3>
                <p
                  data-testid="album-picker-selected-count"
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  {t("gallery.adminAlbums.pickerSelectedCount").replace(
                    "{count}",
                    String(pickerSelected.length),
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerAlbum(null)}
                className="rounded-lg p-1.5 hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b bg-muted/20 px-5 py-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={pickerSearch}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPickerSearch(v);
                    void loadPickerCatalog(v, pickerFromDate, pickerToDate);
                  }}
                  placeholder={t("gallery.adminAlbums.pickerSearchPlaceholder")}
                  data-testid="album-picker-search"
                  className="w-full rounded-xl border bg-background py-1.5 ps-9 pe-3 text-sm"
                />
              </div>
              <input
                type="date"
                value={pickerFromDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setPickerFromDate(v);
                  void loadPickerCatalog(pickerSearch, v, pickerToDate);
                }}
                aria-label={t("gallery.adminAlbums.pickerFromDate")}
                data-testid="album-picker-from-date"
                className="rounded-xl border bg-background px-2.5 py-1.5 text-xs"
              />
              <input
                type="date"
                value={pickerToDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setPickerToDate(v);
                  void loadPickerCatalog(pickerSearch, pickerFromDate, v);
                }}
                aria-label={t("gallery.adminAlbums.pickerToDate")}
                data-testid="album-picker-to-date"
                className="rounded-xl border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
              {/* Available Gallery Catalog */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("gallery.photosTab")} ({pickerCatalog.length})
                </p>
                {pickerLoading ? (
                  <div className="h-40 animate-pulse rounded-xl bg-muted/40" />
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {pickerCatalog.map((photo) => {
                      const isSelected = pickerSelected.some((s) => s.id === photo.id);
                      const label =
                        (isAr
                          ? photo.captionAr || photo.captionEn
                          : photo.captionEn || photo.captionAr) || "Photo";
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => toggleSelectPhoto(photo)}
                          data-testid={`album-picker-option-${photo.id}`}
                          aria-pressed={isSelected}
                          className={`group relative aspect-square overflow-hidden rounded-xl border-2 text-start ${
                            isSelected
                              ? "border-primary ring-2 ring-primary/30"
                              : "border-transparent"
                          }`}
                        >
                          <SmoothImage
                            src={toGalleryThumbUrl(photo.imageUrl, true)}
                            alt={label}
                            fill
                            sizes="140px"
                            className="object-cover"
                          />
                          {isSelected ? (
                            <span className="absolute top-1.5 end-1.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                              <Check className="size-3.5" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Order & Cover */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {t("gallery.adminAlbums.coverLabel")}:{" "}
                    {pickerCoverId ? t("gallery.adminAlbums.isCover") : t("gallery.adminAlbums.coverAuto")}
                  </p>
                </div>
                <div className="space-y-2">
                  {pickerSelected.map((photo, idx) => {
                    const isCover = pickerCoverId === photo.id;
                    const label =
                      (isAr
                        ? photo.captionAr || photo.captionEn
                        : photo.captionEn || photo.captionAr) || `#${idx + 1}`;
                    return (
                      <div
                        key={photo.id}
                        data-testid={`album-picker-selected-${photo.id}`}
                        className="flex items-center gap-2 rounded-xl border bg-background p-2"
                      >
                        <div className="relative size-12 shrink-0 overflow-hidden rounded-lg">
                          <SmoothImage
                            src={toGalleryThumbUrl(photo.imageUrl, true)}
                            alt={label}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">
                          {label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPickerCoverId(isCover ? null : photo.id)}
                          data-testid={`album-picker-set-cover-${photo.id}`}
                          title={t("gallery.adminAlbums.setCover")}
                          className={`rounded-lg p-1.5 ${
                            isCover
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted text-muted-foreground"
                          }`}
                        >
                          <Star className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSelected(idx, -1)}
                          data-testid={`album-picker-move-up-${photo.id}`}
                          aria-label={t("gallery.adminAlbums.moveUp")}
                          className="rounded-lg p-1.5 hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pickerSelected.length - 1}
                          onClick={() => moveSelected(idx, 1)}
                          data-testid={`album-picker-move-down-${photo.id}`}
                          aria-label={t("gallery.adminAlbums.moveDown")}
                          className="rounded-lg p-1.5 hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSelectPhoto(photo)}
                          aria-label={t("gallery.adminAlbums.removePhoto")}
                          className="rounded-lg p-1.5 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t px-5 py-3">
              <Button type="button" variant="outline" onClick={() => setPickerAlbum(null)}>
                {isAr ? "إلغاء" : "Cancel"}
              </Button>
              <Button
                type="button"
                disabled={pickerSaving}
                onClick={() => void handleSavePickerPhotos()}
                data-testid="album-picker-save-btn"
              >
                {t("gallery.adminAlbums.pickerSave")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {ConfirmDialogComponent}
    </div>
  );
}
