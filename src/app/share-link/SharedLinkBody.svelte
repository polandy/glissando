<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import RadioGroup from "../components/RadioGroup.svelte";
  import { getTranslator } from "../i18n/context";
  import QrCodeFigure from "./QrCodeFigure.svelte";
  import { sharePromise } from "./share-summary";
  import { SHARE_EXPIRY_CHOICES, DEFAULT_SHARE_EXPIRY, type ShareExpiryId } from "./share-expiry";
  import type { ShareLinkSession } from "./share-link-session";
  import type { SharedLink } from "./shared-link";
  import { inBackground } from "../errors/background";

  /** The share sheet with its link: hand it on, copy it, watch it, scan it, change its end. */
  let {
    session,
    link,
    changing,
    copied,
    qrCodeShown,
    title,
    hasMusic,
    copyMadeAt = null,
    onUpdate = null,
  }: {
    session: ShareLinkSession;
    link: SharedLink;
    /** A request is on its way: the end date waits for it. */
    changing: boolean;
    copied: boolean;
    qrCodeShown: boolean;
    /** The slideshow's title, handed to the browser's share sheet. */
    title: string;
    hasMusic: boolean;
    /** A device slideshow's link shows its copy, sent at this ISO 8601 time; null otherwise. */
    copyMadeAt?: string | null;
    /** "Update the link": sends the slideshow again into the same copy; null offers none. */
    onUpdate?: (() => void) | null;
  } = $props();

  const translator = getTranslator();
  const { t, formatDate } = translator;
  const options = $derived(
    SHARE_EXPIRY_CHOICES.map(({ id, label }) => ({ value: id, label: t(label) })),
  );
  const endLine = $derived.by(() => {
    if (link.expiresAt === null) return t("share.worksUntilOff");
    const date = formatDate(link.expiresAt);
    return t(link.expired ? "share.expiredSince" : "share.worksUntil", { date });
  });

  let expiryShown = $state(false);
  let changeButton = $state<HTMLButtonElement>();

  function choose(expiry: ShareExpiryId): void {
    // The chosen radio goes with its group, so the focus moves back first.
    changeButton?.focus();
    expiryShown = false;
    inBackground(session.changeExpiry(expiry));
  }
</script>

{#if !link.expired}
  <p class="promise">{sharePromise(translator, { title, hasMusic })}</p>
{/if}
<div class="link-box">
  <output class="mono" aria-label={t("share.link")}>{link.url}</output>
  {#if session.canCopy}
    <button
      class="btn"
      class:primary={!session.canUseShareSheet}
      class:copied
      type="button"
      onclick={() => inBackground(session.copy())}
    >
      <Icon name={copied ? "check" : "copy"} />{copied ? t("share.copied") : t("share.copy")}
    </button>
  {/if}
</div>
{#if session.canUseShareSheet}
  <button
    class="btn primary large"
    type="button"
    onclick={() => inBackground(session.shareVia(title))}
  >
    <Icon name="share" />{t("share.shareVia")}
  </button>
{/if}
<div class="ways">
  <button class="btn" type="button" onclick={() => session.openAsViewer()}>
    <Icon name="eye" />{t("share.openAsViewer")}
  </button>
  <button
    class="btn"
    type="button"
    aria-pressed={qrCodeShown}
    onclick={() => session.toggleQrCode()}
  >
    <Icon name="qrCode" />{t("share.qrCode")}
  </button>
</div>
{#if qrCodeShown}
  <QrCodeFigure url={link.url} />
{/if}
{#if copyMadeAt !== null}
  <div class="end">
    <p>{t("share.copyAsOf", { date: formatDate(copyMadeAt) })}</p>
    {#if onUpdate !== null}
      <button class="btn" type="button" onclick={onUpdate}>{t("share.updateCopy")}</button>
    {/if}
  </div>
{/if}
<div class="end">
  <p>
    {endLine}
    {#if copyMadeAt === null}{t("share.liveBefore")}{/if}
  </p>
  <button
    bind:this={changeButton}
    class="btn"
    type="button"
    aria-expanded={expiryShown}
    aria-disabled={changing}
    onclick={() => {
      if (!changing) expiryShown = !expiryShown;
    }}
  >
    {t("share.changeExpiry")}
  </button>
</div>
{#if expiryShown}
  <RadioGroup
    label={t("share.expiryLabel")}
    {options}
    value={link.expiresAt === null ? DEFAULT_SHARE_EXPIRY : null}
    onSelect={choose}
    arrowsSelect={false}
  />
{/if}

<style>
  .link-box {
    display: flex;
    gap: 8px;
  }
  output {
    display: block;
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0 12px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-raised);
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-medium);
    line-height: 42px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: all;
  }
  .link-box .btn {
    height: 44px;
    min-width: 104px;
  }
  .link-box .copied {
    border-color: transparent;
    color: var(--gl-ink);
    background: var(--gl-mint-tint);
  }
  /* On a narrow phone, a long label wraps the row rather than squeezing its neighbours. */
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .ways .btn {
    flex: 1 1 auto;
    padding: 0 12px;
  }
  .ways .btn[aria-pressed="true"] {
    border-color: var(--gl-faint);
    background: var(--gl-hover);
  }
  .promise {
    margin: 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .end {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
  }
  .end p {
    min-width: 0;
    margin: 0;
  }
</style>
