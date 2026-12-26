<script lang="ts">
  import Separated from "../components/Separated.svelte";
  import {
    NO_CONNECTION,
    UPDATE_HELD,
    UPDATE_READY,
    type StatusBarAction,
    type StatusBarView,
  } from "../../pwa/status-bar-view";
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";
  import type { MessageKey } from "../i18n/messages";

  let {
    view,
    onAction,
    onDismissHint,
  }: {
    view: StatusBarView;
    onAction: (action: StatusBarAction) => void;
    onDismissHint: () => void;
  } = $props();

  const { t } = getTranslator();

  const STATUS_TEXT: Readonly<
    Record<StatusBarView["status"], { readonly wide: MessageKey; readonly narrow: MessageKey }>
  > = {
    [UPDATE_READY]: { wide: "pwa.status.updateReady", narrow: "pwa.status.updateReadyNarrow" },
    [UPDATE_HELD]: { wide: "pwa.status.updateHeld", narrow: "pwa.status.updateHeldNarrow" },
    insecure: { wide: "pwa.status.insecure", narrow: "pwa.status.insecureNarrow" },
    storageRefused: {
      wide: "pwa.status.storageRefused",
      narrow: "pwa.status.storageRefusedNarrow",
    },
    [NO_CONNECTION]: { wide: "pwa.status.noConnection", narrow: "pwa.status.noConnectionNarrow" },
    installed: { wide: "pwa.status.installed", narrow: "pwa.status.installedNarrow" },
    offline: { wide: "pwa.status.offline", narrow: "pwa.status.offlineNarrow" },
  };
  const WARNING_STATUSES: ReadonlySet<StatusBarView["status"]> = new Set([
    "insecure",
    NO_CONNECTION,
    "storageRefused",
  ]);

  const UPDATE_STATUSES: ReadonlySet<StatusBarView["status"]> = new Set([
    UPDATE_READY,
    UPDATE_HELD,
  ]);

  const text = $derived(STATUS_TEXT[view.status]);
  const action = $derived(view.action);
</script>

<footer class="status" class:update={UPDATE_STATUSES.has(view.status)}>
  <span class="text">
    <span class="dot" class:warning={WARNING_STATUSES.has(view.status)}></span>
    <span class="wide"><Separated text={t(text.wide)} /></span>
    <span class="narrow"><Separated text={t(text.narrow)} /></span>
  </span>
  {#if action.kind === "reload"}
    <button class="btn primary small" type="button" onclick={() => onAction(action)}>
      <Icon name="refresh" />{t("pwa.reload")}
    </button>
  {:else if action.kind === "why"}
    <button class="btn ghost small" type="button" onclick={() => onAction(action)}>
      <Icon name="info" />{t("pwa.why")}
    </button>
  {:else if action.kind === "keepSafe"}
    <button class="btn small" type="button" onclick={() => onAction(action)}>
      <Icon name="info" />{t("pwa.keepSafe")}
    </button>
  {:else if action.kind === "installPrompt" || action.kind === "installGuide"}
    <span class="hint">
      <button class="btn small" type="button" onclick={() => onAction(action)}>
        <Icon name="install" />{t(
          action.kind === "installPrompt" ? "pwa.installApp" : "pwa.installAsApp",
        )}
      </button>
      {#if action.dismissible}
        <button
          class="icon-btn small"
          type="button"
          aria-label={t("pwa.hideHint")}
          onclick={onDismissHint}
        >
          <Icon name="close" />
        </button>
      {/if}
    </span>
  {/if}
</footer>

<style>
  .status {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    min-height: 46px;
    padding: 6px 10px 6px 24px;
    border-top: 1px solid var(--gl-line);
    background: var(--gl-surface);
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  /* Never narrower than this or its longest word: the action wraps to the next line instead. */
  .text {
    flex: 1 1 10em;
    min-width: auto;
    max-width: 100%;
    overflow-wrap: break-word;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  /* Lets a word wider than the whole bar break inside it. */
  .text > span {
    min-width: 0;
  }
  .text ~ * {
    margin-left: auto;
  }
  .dot {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
  .dot.warning {
    background: var(--gl-lemon);
  }
  /* A waiting version tints the whole bar, so it is seen from anywhere on the screen. */
  .status.update {
    min-height: 56px;
    border-top-color: var(--gl-accent-line);
    background: var(--gl-accent-tint);
    color: var(--gl-ink);
    font-size: var(--gl-size-body);
    font-weight: var(--gl-weight-semibold);
  }
  .status.update .dot {
    background: var(--gl-accent);
    box-shadow: 0 0 0 4px var(--gl-accent-halo);
  }
  .narrow {
    display: none;
  }
  .hint {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .btn.small:not(.ghost, .primary) {
    color: var(--gl-ink);
  }
  .btn.small:not(.ghost, .primary) :global(.icon) {
    color: var(--gl-accent-text);
  }
  @container (max-width: 720px) {
    /* The right side keeps room for the touch pad of the hint's small close button (base.css). */
    .status {
      padding: 6px 8px 6px 16px;
    }
    .wide {
      display: none;
    }
    .narrow {
      display: inline;
    }
  }
</style>
