import { useDebounceFn } from "@vueuse/core";
import { onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import type { Project } from "@/db/schema";
import type { Size } from "@/engine/compositor/layout";
import { parseStyle, type ProjectStyle } from "@/engine/compositor/style";
import { projects } from "@/features/projects/services";

/** Largest side of a stored background image; bigger photos are scaled down before they are kept. */
const MAX_IMAGE_SIDE = 3840;
/** Largest file accepted as a background image. */
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/**
 * The style being edited for one project. It is read once per project (later database updates are this
 * editor's own saves), applied to the preview at once, and saved a moment after the last change.
 */
export function useProjectStyle(project: Ref<Project | undefined>) {
  const style = ref<ProjectStyle | null>(null);
  const backgroundImage = shallowRef<{ source: ImageBitmap; size: Size } | null>(null);
  const uploadError = ref<string | null>(null);
  let loadedFor: string | null = null;

  watch(
    project,
    (p) => {
      if (!p || p.id === loadedFor) return;
      loadedFor = p.id;
      style.value = parseStyle(p.style);
    },
    { immediate: true },
  );

  const save = useDebounceFn(async (id: string, value: ProjectStyle) => {
    await projects.setStyle(id, value);
  }, 300);
  watch(
    style,
    (value, old) => {
      if (value && old && loadedFor) void save(loadedFor, value);
    },
    { deep: true },
  );

  // Decodes the chosen background image once; the compositor keeps it as a texture.
  let imageToken = 0;
  watch(
    () => (style.value?.background.kind === "image" ? style.value.background.assetId : null),
    async (assetId) => {
      const token = ++imageToken;
      const previous = backgroundImage.value;
      if (!assetId) {
        backgroundImage.value = null;
        previous?.source.close();
        return;
      }
      const asset = await projects.getAsset(assetId);
      if (!asset || token !== imageToken) return;
      const bitmap = await createImageBitmap(asset.blob);
      if (token !== imageToken) {
        bitmap.close();
        return;
      }
      backgroundImage.value = {
        source: bitmap,
        size: { width: bitmap.width, height: bitmap.height },
      };
      previous?.source.close();
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    backgroundImage.value?.source.close();
  });

  /** Stores an image file as a background (scaled down if huge) and selects it. */
  async function addBackground(file: File): Promise<void> {
    uploadError.value = null;
    if (!file.type.startsWith("image/")) {
      uploadError.value = "That file is not an image.";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      uploadError.value = "That image is over 25 MB.";
      return;
    }
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      uploadError.value = "This browser cannot read that image.";
      return;
    }
    let blob: Blob = file;
    let { width, height } = bitmap;
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
    if (scale < 1) {
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
      blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
    }
    bitmap.close();
    const assetId = await projects.addAsset({
      kind: "background",
      name: file.name,
      blob,
      width,
      height,
    });
    if (style.value) style.value = { ...style.value, background: { kind: "image", assetId } };
  }

  return { style, backgroundImage, addBackground, uploadError };
}
