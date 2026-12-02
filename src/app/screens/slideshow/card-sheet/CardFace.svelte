<script lang="ts">
  import { onMount } from "svelte";
  import { BACKDROP_BLUR_RADIUS_SHARE } from "../../../../player/backdrop-blur";
  import { canvasCardMeasure } from "../../../../player/card-measure";
  import { cardStyles, type CardStyles } from "../../../../player/card-style";
  import { CARD_STYLE_SPECS, type CardTextSpec } from "../../../../player/card-style-table";
  import { cardTimingAt } from "../../../../player/card-timing";
  import { VEIL_CONTRAST_SHARE, VEIL_SATURATION_SHARE } from "../../../../player/card-veil";
  import { loadFonts, type FontSpec, type Fonts } from "../../../../player/fonts";
  import type { Card } from "../../../../player/slideshow";
  import { styleAttr, withDrift } from "./card-preview-model";
  import { inBackground } from "../../../errors/background";

  /** One card at `elapsedMs` (TITLE_SLIDES.md), drawn as `card-style.ts`; `fonts` is injected. */
  let {
    card,
    ground,
    pictureUrl,
    elapsedMs,
    reducedMotion = false,
    fonts,
  }: {
    card: Card;
    ground?: string | undefined;
    pictureUrl?: string | undefined;
    elapsedMs: number;
    reducedMotion?: boolean;
    fonts: Fonts;
  } = $props();

  let host: HTMLDivElement;
  let stage = $state({ width: 0, height: 0 });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        stage = { width: entry.contentRect.width, height: entry.contentRect.height };
      }
    });
    observer.observe(host);
    return () => observer.disconnect();
  });

  // Fonts load once per style, so a title edit must not hide text while a loaded font "reloads".
  let fontsReady = $state(false);
  // A load that outlives its style must not mark the next style's fonts ready.
  let loadedStyle: Card["style"] | undefined;
  let loadRun = 0;
  $effect(() => {
    const style = card.style;
    if (style === loadedStyle) {
      return;
    }
    loadedStyle = style;
    fontsReady = false;
    const run = ++loadRun;
    const spec = CARD_STYLE_SPECS[style];
    const loaded = loadFonts(fonts, [toFontSpec(spec.title), toFontSpec(spec.subtitle)])
      .catch((error: unknown) => {
        console.error(`the ${style} card font did not load; it draws with a fallback font`, error);
      })
      .then(() => {
        if (run === loadRun) {
          fontsReady = true;
        }
      });
    inBackground(loaded);
  });

  function toFontSpec(spec: CardTextSpec): FontSpec {
    return {
      family: spec.fontFamily,
      weight: spec.fontWeight,
      style: spec.italic ? "italic" : "normal",
    };
  }

  const styles = $derived<CardStyles | null>(
    stage.width === 0 || stage.height === 0 || !fontsReady
      ? null
      : cardStyles(
          card,
          stage,
          canvasCardMeasure(CARD_STYLE_SPECS[card.style].title, stage),
          canvasCardMeasure(CARD_STYLE_SPECS[card.style].subtitle, stage),
        ),
  );

  const timing = $derived(cardTimingAt(card, elapsedMs, reducedMotion));
  const veilTint = $derived(card.veil?.tint);
  const blurPx = $derived(BACKDROP_BLUR_RADIUS_SHARE * Math.max(stage.width, stage.height));
  const pictureFilter = $derived(
    timing.veilAmount <= 0
      ? "none"
      : `blur(${blurPx * timing.veilAmount}px) saturate(${1 - VEIL_SATURATION_SHARE * timing.veilAmount}) contrast(${1 - VEIL_CONTRAST_SHARE * timing.veilAmount})`,
  );
</script>

<div class="face" bind:this={host} data-testid="card-face">
  {#if ground !== undefined}
    <div class="ground" style:background={ground}></div>
  {:else if pictureUrl !== undefined}
    <img class="picture" src={pictureUrl} alt="" style:filter={pictureFilter} />
    {#if veilTint !== undefined && timing.veilAmount > 0}
      <div
        class="veil"
        data-testid="card-tint-veil"
        style:background={veilTint}
        style:opacity={timing.veilAmount * 0.55}
      ></div>
    {/if}
  {/if}
  {#if styles !== null}
    <div class="text" style:opacity={timing.textOpacity} aria-hidden="true">
      {#each styles.titleLines as line (line.text + "title")}
        <div style={styleAttr(withDrift(line.declarations, timing.driftEm))}>{line.text}</div>
      {/each}
      {#each styles.subtitleLines as line (line.text + "subtitle")}
        <div style={styleAttr(withDrift(line.declarations, timing.driftEm))}>{line.text}</div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .face {
    position: relative;
    overflow: hidden;
    width: 100%;
    height: 100%;
    background: var(--gl-hover);
  }
  .ground,
  .picture,
  .veil {
    position: absolute;
    inset: 0;
  }
  .picture {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .text {
    position: absolute;
    inset: 0;
  }
</style>
