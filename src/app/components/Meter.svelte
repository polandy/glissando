<script lang="ts">
  /** A progress bar for the eye; `ProgressAnnouncer` tells a screen reader. */
  let { share }: { share: number } = $props();
</script>

<div class="meter">
  <i style:width="{share * 100}%"></i>
</div>

<style>
  .meter {
    height: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: var(--gl-hover);
  }
  .meter i {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--gl-mint);
    transition: width var(--gl-motion-slow) var(--gl-ease);
  }
  @media (prefers-reduced-motion: reduce) {
    .meter i {
      transition: none;
    }
  }
</style>
