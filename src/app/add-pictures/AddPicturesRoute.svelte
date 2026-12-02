<script lang="ts">
  import { inBackground } from "../errors/background";
  import type { ImmichAvailabilityState } from "../../immich/immich-availability";
  import type { AddedPlacement } from "../../library/added-placement";
  import Dialog from "../components/Dialog.svelte";
  import RadioGroup from "../components/RadioGroup.svelte";
  import { addDeviceFilesSheet } from "../server-library/copy-sheet";
  import ImmichBox from "../immich/ImmichBox.svelte";
  import { getTranslator } from "../i18n/context";
  import type { Navigator } from "../navigation/navigator";
  import { isSelectingScreen } from "../navigation/route";
  import ImportFrame from "../import/ImportFrame.svelte";
  import {
    canContinue,
    continueBlockedReason,
    continueBlockedText,
    hasSelection,
  } from "../import/import-view";
  import PictureIntakeBody from "../import/PictureIntakeBody.svelte";
  import type { AddPicturesSession } from "./add-pictures-session";
  import { afterAdding } from "./after-adding";
  import AfterAddingBox from "./AfterAddingBox.svelte";
  import PlacementPreview from "./PlacementPreview.svelte";

  /** Adding pictures to a slideshow: the import's pictures step without its steps and music. */
  let {
    session,
    loadThumbnail,
    loadPicture,
    onError,
    onDiscard,
    onCommit,
    onCopyAndAdd,
    immich,
    onOpenImmich,
    onImmichSettings,
    guardLeave,
  }: {
    session: AddPicturesSession;
    loadThumbnail: (pictureId: string) => Promise<Blob>;
    loadPicture: (pictureId: string) => Promise<Blob>;
    onError: (error: unknown) => void;
    /** Throws the selection away; `leave` also goes back to the slideshow. */
    onDiscard: (leave: boolean) => void;
    /** Stores the new pictures into the slideshow; settles once that is done or reported. */
    onCommit: () => Promise<void>;
    /** Files from this device for a server slideshow, confirmed to go into a device copy. */
    onCopyAndAdd: (files: readonly File[]) => void;
    immich: ImmichAvailabilityState;
    onOpenImmich: () => void;
    /** An Immich problem's details are in the settings. */
    onImmichSettings: () => void;
    /** Registers the check that keeps a selection from being dropped silently by the browser back. */
    guardLeave: Navigator["guardLeave"];
  } = $props();

  const translator = getTranslator();
  const { t } = translator;

  // The session is fixed for the screen's lifetime.
  // svelte-ignore state_referenced_locally
  let importState = $state.raw(session.intake.pictures.state);
  let confirmingDiscard = $state(false);
  let committing = $state(false);
  let filesToCopy = $state.raw<readonly File[]>([]);
  // svelte-ignore state_referenced_locally
  let placement = $state(session.placement);

  $effect(() => session.intake.pictures.subscribe((next) => (importState = next)));
  // svelte-ignore state_referenced_locally
  let cullingState = $state.raw(session.intake.culling.state);
  $effect(() => session.intake.culling.subscribe((next) => (cullingState = next)));

  // svelte-ignore state_referenced_locally
  const linking = session.home === "server";
  const ready = $derived(canContinue(importState, cullingState));
  const blockedReason = $derived(continueBlockedReason(importState, cullingState));
  const after = $derived(
    ready ? afterAdding(session.slideshow, importState.pictures, placement) : null,
  );

  function place(chosen: AddedPlacement): void {
    session.placement = chosen;
    placement = chosen;
  }

  $effect(() =>
    guardLeave((to) => {
      if (isSelectingScreen(to) || !hasSelection(importState)) {
        return true;
      }
      confirmingDiscard = true;
      return false;
    }),
  );

  function leave(): void {
    if (hasSelection(importState)) {
      confirmingDiscard = true;
    } else {
      onDiscard(true);
    }
  }

  function add(files: readonly File[]): void {
    if (files.length === 0) return;
    if (linking) filesToCopy = files;
    else session.addPictures(files);
  }

  function copyAndAdd(): void {
    const files = filesToCopy;
    filesToCopy = [];
    onCopyAndAdd(files);
  }

  function commit(): void {
    committing = true;
    inBackground(onCommit().finally(() => (committing = false)));
  }
</script>

<ImportFrame
  step={null}
  crumbs={[t("start.library"), session.slideshow.title, t("add.title")]}
  onBack={leave}
  backDisabled={committing}
>
  <div>
    <h1 class="title">{t("add.title")}</h1>
    <p class="lead">
      {session.slideshow.ownOrder ? t("add.leadOwnOrder") : t("add.leadByDate")}
      {#if !linking}{t("add.leadDownscale")}{/if}
    </p>
  </div>

  <PictureIntakeBody
    intake={session.intake}
    {loadThumbnail}
    {loadPicture}
    {onError}
    onFiles={add}
    {linking}
    copyToAdd={linking}
    onDiscard={() => onDiscard(false)}
    {immich}
    {onOpenImmich}
    arrangement={null}
  >
    {#snippet sources()}
      <ImmichBox state={immich} onOpen={onOpenImmich} onSettings={onImmichSettings} />
    {/snippet}
  </PictureIntakeBody>

  {#if after?.placement}
    <section class="card where">
      <h2 class="eyebrow">{t("add.placementTitle")}</h2>
      <RadioGroup
        label={t("add.placementTitle")}
        options={[
          {
            value: "byCaptureDate",
            label: t("add.placementByDate"),
            hint: t("add.placementByDateHint"),
          },
          {
            value: "atEnd",
            label: t("add.placementAtEnd"),
            hint: t("add.placementAtEndHint", { number: after.pictures.before }),
          },
        ]}
        value={placement}
        onSelect={place}
      />
    </section>
  {/if}

  {#if after !== null}
    <AfterAddingBox {after}>
      {#if after.placement}
        <PlacementPreview preview={after.placement} {loadThumbnail} {onError} />
      {/if}
    </AfterAddingBox>
  {/if}

  {#snippet actions()}
    {#if blockedReason !== null}
      <span class="blocked-reason muted">{continueBlockedText(blockedReason, t)}</span>
    {/if}
    <button class="btn ghost" type="button" disabled={committing} onclick={leave}>
      {t("common.cancel")}
    </button>
    <button class="btn primary" type="button" disabled={!ready || committing} onclick={commit}>
      {ready ? t("add.add", { count: importState.pictures.length }) : t("add.titleShort")}
    </button>
  {/snippet}
</ImportFrame>

{#if filesToCopy.length > 0}
  {@const sheet = addDeviceFilesSheet(translator, session.slideshow, filesToCopy.length)}
  <Dialog
    title={sheet.title}
    message={sheet.message}
    onCancel={() => (filesToCopy = [])}
    actions={[
      { label: t("common.cancel"), tone: "ghost", onSelect: () => (filesToCopy = []) },
      { label: sheet.confirm, tone: "primary", onSelect: copyAndAdd },
    ]}
  />
{/if}

{#if confirmingDiscard}
  <Dialog
    title={t("import.discardTitle")}
    message={t("import.discardText")}
    onCancel={() => (confirmingDiscard = false)}
    actions={[
      { label: t("import.keepChoosing"), onSelect: () => (confirmingDiscard = false) },
      {
        label: t("import.discard"),
        tone: "danger",
        onSelect: () => {
          confirmingDiscard = false;
          onDiscard(true);
        },
      },
    ]}
  />
{/if}

<style>
  .blocked-reason {
    margin-right: auto;
    font-size: var(--gl-size-label);
  }
  .where {
    display: grid;
    gap: 10px;
  }
  .where h2 {
    margin: 0;
  }
</style>
