<script lang="ts">
  import { tick } from "svelte";
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";
  import { inBackground } from "../errors/background";

  /** The card's ⋯ button and its menu: a popover on wide screens, a bottom sheet on narrow ones. */
  let {
    title,
    onRename,
    onDuplicate,
    onSaveAsFile,
    onDelete,
  }: {
    title: string;
    onRename: () => void;
    onDuplicate: () => void;
    onSaveAsFile: () => void;
    onDelete: () => void;
  } = $props();

  const { t } = getTranslator();

  let open = $state(false);
  let toggle = $state<HTMLButtonElement>();

  function focusFirstItem(menu: HTMLElement): void {
    menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }

  async function close(): Promise<void> {
    open = false;
    await tick();
    toggle?.focus();
  }

  function choose(action: () => void): void {
    open = false;
    action();
  }

  function keydown(event: KeyboardEvent): void {
    const menu = event.currentTarget as HTMLElement;
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      inBackground(close());
      return;
    }
    const items = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const target = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      items[target]?.focus();
    }
  }
</script>

<div class="card-menu">
  <button
    class="more"
    type="button"
    aria-label={t("card.actions", { title })}
    aria-haspopup="menu"
    aria-expanded={open}
    bind:this={toggle}
    onclick={() => (open = !open)}
  >
    <Icon name="more" />
  </button>
  {#if open}
    <button
      class="scrim"
      type="button"
      tabindex="-1"
      aria-hidden="true"
      onclick={() => inBackground(close())}
    ></button>
    <div class="menu" role="menu" tabindex="-1" use:focusFirstItem onkeydown={keydown}>
      <span class="sheet-title">{title}</span>
      <button class="item" type="button" role="menuitem" onclick={() => choose(onRename)}>
        <Icon name="pencil" />{t("card.rename")}
      </button>
      <button class="item" type="button" role="menuitem" onclick={() => choose(onDuplicate)}>
        <Icon name="files" />{t("card.duplicate")}
      </button>
      <button class="item" type="button" role="menuitem" onclick={() => choose(onSaveAsFile)}>
        <Icon name="download" />{t("card.saveAsFile")}
      </button>
      <hr />
      <button class="item danger" type="button" role="menuitem" onclick={() => choose(onDelete)}>
        <Icon name="trash" />{t("card.delete")}
      </button>
    </div>
  {/if}
</div>

<style>
  /* Sits on the cover's top-right corner; the scrim keeps it readable on any picture. */
  .card-menu {
    position: absolute;
    top: 8px;
    right: 8px;
  }
  .more {
    position: relative;
    isolation: isolate;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--gl-cover-button-ink);
    cursor: pointer;
  }
  /* The round look is a layer, so a tap in the square's corners still hits the button. */
  .more::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: 50%;
    background: var(--gl-cover-button-bg);
    backdrop-filter: blur(4px);
  }
  .more:hover::before,
  .more[aria-expanded="true"]::before {
    background: var(--gl-cover-button-bg-active);
  }
  /* Catches the click outside the menu that closes it. */
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 4;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: default;
  }
  .menu {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 5;
    display: grid;
    min-width: 220px;
    padding: 6px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius-large);
    background: var(--gl-surface);
    box-shadow: var(--gl-shadow);
  }
  .sheet-title {
    display: none;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--gl-radius-tile);
    background: transparent;
    color: var(--gl-ink);
    font-size: var(--gl-size-body);
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
  }
  .item:hover {
    background: var(--gl-hover);
  }
  .danger {
    color: var(--gl-danger-text);
  }
  hr {
    width: 100%;
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--gl-line);
  }
  @media (max-width: 720px) {
    .scrim {
      background: var(--gl-backdrop);
    }
    .menu {
      position: fixed;
      inset: auto 0 0;
      min-width: 0;
      padding: 8px 12px 20px;
      border-width: 1px 0 0;
      border-radius: 20px 20px 0 0;
    }
    .sheet-title {
      display: block;
      overflow: hidden;
      padding: 8px 12px 6px;
      color: var(--gl-muted);
      font-size: var(--gl-size-meta);
      font-weight: var(--gl-weight-semibold);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }
</style>
