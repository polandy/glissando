<script lang="ts">
  /** The summary and two rows while the list is read, in their final sizes. */
  let { labelId }: { labelId: string } = $props();

  const ROWS = [1, 2];
</script>

<p class="summary"><span class="bar"></span></p>
<ul aria-busy="true" aria-labelledby={labelId}>
  {#each ROWS as row (row)}
    <li aria-hidden="true">
      <div class="top">
        <span class="thumb bar"></span>
        <div class="name"><span class="bar"></span><span class="bar"></span></div>
      </div>
      <div class="facts">
        <p><span class="bar"></span></p>
        <p><span class="bar"></span></p>
        <p><span class="bar"></span></p>
      </div>
      <div class="actions"><span class="off bar"></span><span class="copy bar"></span></div>
    </li>
  {/each}
</ul>

<style>
  .bar {
    display: block;
    border-radius: var(--gl-radius-small);
    background: linear-gradient(
      90deg,
      var(--gl-hover) 0%,
      var(--gl-line) 50%,
      var(--gl-hover) 100%
    );
    background-size: 200% 100%;
    animation: gl-shimmer var(--gl-loop-shimmer) linear infinite;
  }
  .summary {
    display: flex;
    align-items: center;
    height: 20px;
    margin: 0;
  }
  .summary .bar {
    width: 62%;
    height: 13px;
  }
  ul {
    display: grid;
    gap: var(--gl-space-10);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    gap: var(--gl-space-10);
    padding: var(--gl-space-12);
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--gl-space-12);
  }
  .thumb {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: var(--gl-radius-tile);
  }
  .name {
    flex: 1;
    display: grid;
    gap: var(--gl-space-8);
  }
  .name .bar {
    width: 60%;
    height: 14px;
  }
  .name .bar:last-child {
    width: 40%;
    height: 12px;
  }
  .facts {
    display: grid;
    gap: 3px;
    font-size: var(--gl-size-small);
  }
  .facts p {
    display: flex;
    align-items: center;
    height: 1.45em;
    margin: 0;
  }
  .facts .bar {
    width: 70%;
    height: 11px;
  }
  .facts p:nth-child(2) .bar {
    width: 55%;
  }
  .facts p:last-child .bar {
    width: 62%;
  }
  .actions {
    display: flex;
    justify-content: space-between;
  }
  .actions .bar {
    height: 38px;
    border-radius: var(--gl-radius);
  }
  .off {
    width: 110px;
  }
  .copy {
    width: 140px;
  }
  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
    }
  }
</style>
