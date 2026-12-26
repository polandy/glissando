<script lang="ts">
  import { tick, untrack } from "svelte";
  import type { ImmichAvailabilityState } from "../../immich/immich-availability";
  import ImmichSettingsGroup from "../immich/ImmichSettingsGroup.svelte";
  import Sheet from "../components/Sheet.svelte";
  import SheetHeader from "../components/SheetHeader.svelte";
  import type { LinksSettings } from "../link-list/links-settings";
  import { hostToasts } from "../components/toast-host";
  import LinksStep from "../link-list/LinksStep.svelte";
  import BackupGroup from "./BackupGroup.svelte";
  import FrameSettingsGroup from "./FrameSettingsGroup.svelte";
  import LinksGroup from "./LinksGroup.svelte";
  import SlideshowHintGroup from "./SlideshowHintGroup.svelte";
  import RadioGroup, { type RadioOption } from "../components/RadioGroup.svelte";
  import { getTranslator } from "../i18n/context";
  import type { MessageKey } from "../i18n/messages";
  import type { Language } from "../i18n/translator";
  import type { SettingsState } from "./app-settings";
  import type { BuildInfo } from "./build-info";
  import type { LanguagePreference } from "./language";
  import {
    effectivePlaybackQuality,
    type PlaybackQuality,
    type PlaybackQualityPreference,
  } from "./playback-quality";
  import type { ThemePreference } from "./theme";
  import { DOCUMENTATION_URL, SELF_HOSTING_GUIDE_URL, SOURCE_CODE_URL } from "./project-links";
  import { THIRD_PARTY_LICENSES_FILE } from "./third-party-licenses";
  import VersionGroup from "./VersionGroup.svelte";
  import { inBackground } from "../errors/background";
  import type { WhatsNew } from "../whatsnew/whats-new.svelte";
  import WhatsNewVersions from "../whatsnew/WhatsNewVersions.svelte";

  let {
    state: settings,
    immich,
    build,
    whatsNew,
    updateWaiting,
    workUnfinished,
    onUpdate,
    onTheme,
    onLanguage,
    serverOn,
    screenShortEdge,
    onPlaybackQuality,
    frameCardShown,
    onSetUpFrame,
    onFrameCardShown,
    onCheckImmich,
    onReload,
    onSaveAll,
    links,
    onClose,
  }: {
    state: SettingsState;
    immich: ImmichAvailabilityState;
    build: BuildInfo;
    /** The release texts, listed behind the version (docs/dev/app/WHATSNEW_SCREEN.md). */
    whatsNew: WhatsNew;
    /** A new version waits to take over (ADR-0005). */
    updateWaiting: boolean;
    /** An import, an export or a kept selection that a reload would lose. */
    workUnfinished: boolean;
    /** Lets the waiting version take over and reloads. */
    onUpdate: () => void;
    onCheckImmich: () => void;
    /** Saves every slideshow on this device as one ZIP. */
    onSaveAll: () => void;
    /** Reloads the app, e.g. so the owner's proxy can ask for a new sign-in. */
    onReload: () => void;
    onTheme: (theme: ThemePreference) => void;
    onLanguage: (language: LanguagePreference) => void;
    /** The server library is on: its slideshows' quality can be chosen and Immich is offered. */
    serverOn: boolean;
    /** This screen's short edge in device pixels, what "auto" decides by. */
    screenShortEdge: number;
    onPlaybackQuality: (quality: PlaybackQualityPreference) => void;
    /** The start screen offers the picture frame card (`docs/dev/app/FRAME.md`). */
    frameCardShown: boolean;
    onSetUpFrame: () => void;
    onFrameCardShown: (shown: boolean) => void;
    links: LinksSettings;
    /** ✕, the scrim, Esc; it should go back through history (see docs/dev/app/NAVIGATION.md). */
    onClose: () => void;
  } = $props();

  const translator = getTranslator();
  const { t } = translator;
  const TITLE_ID = "settings-title";

  const releases = $derived(whatsNew.published(translator.language));
  let releasesOpen = $state(false);
  let whatsNewRow = $state<HTMLButtonElement>();

  function openReleases(): void {
    releasesOpen = true;
    whatsNew.markSeen();
  }

  async function backToSettings(): Promise<void> {
    releasesOpen = false;
    await tick();
    whatsNewRow?.focus();
  }

  let linksGroup = $state<ReturnType<typeof LinksGroup>>();
  let linksWereOpen = false;
  $effect(() => {
    const isOpen = links.open;
    if (linksWereOpen && !isOpen) untrack(() => linksGroup?.focus());
    linksWereOpen = isOpen;
  });

  const CURRENTLY: Readonly<Record<Language, MessageKey>> = {
    de: "settings.currentlyGerman",
    en: "settings.currentlyEnglish",
  };

  const themes: readonly RadioOption<ThemePreference>[] = $derived([
    {
      value: "system",
      label: t("settings.themeSystem"),
      hint: t("settings.themeSystemHint"),
      icon: "monitor",
    },
    { value: "light", label: t("settings.themeLight"), icon: "sun" },
    { value: "dark", label: t("settings.themeDark"), icon: "moon" },
  ]);
  const languages: readonly RadioOption<LanguagePreference>[] = $derived([
    {
      value: "auto",
      label: t("settings.languageAuto"),
      hint: t(CURRENTLY[settings.browserLanguage]),
    },
    { value: "de", label: t("settings.languageGerman") },
    { value: "en", label: t("settings.languageEnglish") },
  ]);

  const QUALITY_NAME: Readonly<Record<PlaybackQuality, MessageKey>> = {
    "1440": "sizeScale.standard",
    "4k": "sizeScale.large",
  };
  const playbackQualities: readonly RadioOption<PlaybackQualityPreference>[] = $derived([
    {
      value: "auto",
      label: t("settings.playbackQualityAuto"),
      hint: t("settings.playbackQualityAutoHint", {
        quality: t(QUALITY_NAME[effectivePlaybackQuality("auto", screenShortEdge)]),
        // A pixel count reads like the options' "1440", without a thousands separator.
        pixels: String(screenShortEdge),
      }),
    },
    {
      value: "1440",
      label: t("sizeScale.standard"),
      hint: t("settings.playbackQualityStandardHint"),
    },
    {
      value: "4k",
      label: t("sizeScale.large"),
      hint: t("settings.playbackQualityLargeHint"),
    },
  ]);
</script>

<Sheet
  labelId={TITLE_ID}
  placement="corner"
  gap="roomy"
  {onClose}
  onCancel={links.open ? links.onBack : undefined}
>
  {#if links.open}
    <LinksStep
      newSession={links.newSession}
      toasts={links.toasts}
      labelId={TITLE_ID}
      onBack={links.onBack}
      {onClose}
    />
  {:else if releasesOpen}
    <SheetHeader
      labelId={TITLE_ID}
      title={t("whatsNew.title")}
      onBack={() => inBackground(backToSettings())}
      {onClose}
    />
    <WhatsNewVersions versions={releases} running={build.version} />
  {:else}
    <SheetHeader labelId={TITLE_ID} title={t("settings.title")} {onClose} />
    <section class="group">
      <div class="eyebrow">{t("settings.appearance")}</div>
      <RadioGroup
        label={t("settings.appearance")}
        options={themes}
        value={settings.theme}
        onSelect={onTheme}
      />
    </section>
    <section class="group">
      <div class="eyebrow">{t("settings.language")}</div>
      <RadioGroup
        label={t("settings.language")}
        options={languages}
        value={settings.language}
        onSelect={onLanguage}
      />
    </section>
    <SlideshowHintGroup />
    {#if serverOn}
      <section class="group">
        <div class="eyebrow">{t("settings.playbackQuality")}</div>
        <RadioGroup
          label={t("settings.playbackQuality")}
          options={playbackQualities}
          value={settings.playbackQuality}
          onSelect={onPlaybackQuality}
        />
      </section>
      <FrameSettingsGroup
        cardShown={frameCardShown}
        onSetUp={onSetUpFrame}
        onCardShown={onFrameCardShown}
      />
      <ImmichSettingsGroup state={immich} onCheck={onCheckImmich} {onReload} />
    {/if}
    {#if links.shown}
      <LinksGroup bind:this={linksGroup} reachability={links.reachability} onOpen={links.onOpen} />
    {/if}
    <BackupGroup {onSaveAll} />
    <VersionGroup
      {build}
      {updateWaiting}
      {workUnfinished}
      {onUpdate}
      onWhatsNew={releases.length > 0 ? openReleases : undefined}
      bind:whatsNewRow
    />
    <p class="footnote">{t("settings.footnote")}</p>
    <div class="links">
      <a href={DOCUMENTATION_URL} target="_blank" rel="noopener noreferrer">
        {t("settings.documentation")}
      </a>
      <a href={SOURCE_CODE_URL} target="_blank" rel="noopener noreferrer">
        {t("settings.sourceCode")}
      </a>
      <a href={THIRD_PARTY_LICENSES_FILE} target="_blank" rel="noopener">
        {t("settings.licenses")}
      </a>
      <a href={SELF_HOSTING_GUIDE_URL} target="_blank" rel="noopener noreferrer">
        {t("settings.selfHosting")}
      </a>
    </div>
  {/if}
  <div class="toasts" use:hostToasts></div>
</Sheet>

<style>
  /* Only the toast in it takes a place, on the screen's edge. */
  .toasts {
    display: contents;
  }
  .group {
    display: grid;
    gap: 8px;
  }
  .footnote {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .links a {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
    text-underline-offset: 3px;
  }
  .links a:hover {
    color: var(--gl-ink);
  }
</style>
