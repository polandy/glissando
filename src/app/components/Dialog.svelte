<script lang="ts" module>
  import type { IconName } from "../../ui-kit/icons";

  /** Button tones: `primary` expected answer, `danger` irreversible, `ghost` dismissal. */
  export const DIALOG_TONE = {
    default: "default",
    primary: "primary",
    danger: "danger",
    ghost: "ghost",
  } as const;

  export interface DialogAction {
    readonly label: string;
    readonly tone?: (typeof DIALOG_TONE)[keyof typeof DIALOG_TONE];
    readonly icon?: IconName;
    /** For work the dialog waits for: "Deleting …" while `running`; the width never changes. */
    readonly progress?: { readonly label: string; readonly running: boolean };
    readonly onSelect: () => void;
  }
</script>

<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  import SteadyLabel from "./SteadyLabel.svelte";

  /** Only when the user must decide or would otherwise lose data (docs/dev/app/WAITING_AND_ERRORS.md). */
  let {
    title,
    message,
    actions,
    onCancel,
    children,
    after,
  }: {
    title: string;
    /** One paragraph each. */
    message: string | readonly string[];
    actions: readonly DialogAction[];
    /** Esc; without it the dialog cannot be dismissed, only answered. */
    onCancel?: () => void;
    /** Shown before the message, e.g. a list of steps. */
    children?: Snippet;
    /** Shown after the message, e.g. a list it introduces. */
    after?: Snippet;
  } = $props();

  const paragraphs = $derived(typeof message === "string" ? [message] : message);

  let dialog: HTMLDialogElement;

  // The native modal dialog traps focus and makes the page behind it inert.
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });

  function cancel(event: Event): void {
    event.preventDefault();
    onCancel?.();
  }
</script>

<dialog bind:this={dialog} aria-labelledby="dialog-title" oncancel={cancel}>
  <h3 id="dialog-title">{title}</h3>
  {@render children?.()}
  {#each paragraphs as paragraph (paragraph)}
    <p>{paragraph}</p>
  {/each}
  {@render after?.()}
  <div class="actions">
    {#each actions as action (action.label)}
      <button
        class="btn"
        class:primary={action.tone === DIALOG_TONE.primary}
        class:danger={action.tone === DIALOG_TONE.danger}
        class:ghost={action.tone === DIALOG_TONE.ghost}
        type="button"
        aria-disabled={action.progress?.running}
        onclick={() => {
          if (action.progress?.running !== true) action.onSelect();
        }}
      >
        {#if action.icon !== undefined}<Icon name={action.icon} />{/if}
        {#if action.progress === undefined}
          {action.label}
        {:else}
          {@const { label, running } = action.progress}
          <SteadyLabel changed={running}>
            {action.label}
            {#snippet other()}<span class="ring" aria-hidden="true"></span>{label}{/snippet}
          </SteadyLabel>
        {/if}
      </button>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    width: calc(100% - 40px);
    max-width: 400px;
    padding: 20px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius-large);
    background: var(--gl-surface);
    color: var(--gl-ink);
    box-shadow: var(--gl-shadow);
  }
  dialog::backdrop {
    background: var(--gl-backdrop);
  }
  h3 {
    margin: 0 0 8px;
    font-family: var(--gl-font-display);
    font-weight: var(--gl-weight-title);
    font-size: var(--gl-size-name);
    letter-spacing: var(--gl-tracking-title);
  }
  p {
    margin: 6px 0;
    color: var(--gl-muted);
    line-height: 1.5;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 18px;
  }
</style>
