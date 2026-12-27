<script lang="ts">
  /** Notchat's mark: a chat bubble shaped like a screen with its notch, and
   *  the spark of the local assistant. `tile` draws it on the app icon's
   *  iris square; otherwise it is a single-colour glyph in currentColor. */
  let { size = 24, tile = false }: { size?: number; tile?: boolean } = $props();
  const uid = $props.id();
</script>

{#if tile}
  <svg class="logo" width={size} height={size} viewBox="100 100 824 824" aria-hidden="true">
    <defs>
      <linearGradient id="bg-{uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7a6bff" />
        <stop offset="1" stop-color="#4433cf" />
      </linearGradient>
      <mask id="cut-{uid}">
        <rect x="100" y="100" width="824" height="824" fill="#fff" />
        <path d="M432 280h160v54a30 30 0 0 1-30 30H462a30 30 0 0 1-30-30z" fill="#000" />
        <path d="M512 436c10 50 32 72 82 82-50 10-72 32-82 82-10-50-32-72-82-82 50-10 72-32 82-82z" fill="#000" />
      </mask>
    </defs>
    <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#bg-{uid})" />
    <path
      mask="url(#cut-{uid})"
      fill="#fff"
      d="M348 310h328a116 116 0 0 1 116 116v156a116 116 0 0 1-116 116H440l-112 70c-10 6-22-3-19-14l18-66a116 116 0 0 1-95-114V426a116 116 0 0 1 116-116z"
    />
  </svg>
{:else}
  <svg class="logo" width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
    <defs>
      <mask id="cut-{uid}">
        <rect width="44" height="44" fill="#fff" />
        <path d="M18.2 7h7.6v2.6a1.6 1.6 0 0 1-1.6 1.6h-4.4a1.6 1.6 0 0 1-1.6-1.6z" fill="#000" />
        <path d="M22 14.6c.6 3 2 4.4 5 5-3 .6-4.4 2-5 5-.6-3-2-4.4-5-5 3-.6 4.4-2 5-5z" fill="#000" />
      </mask>
    </defs>
    <path
      mask="url(#cut-{uid})"
      fill="currentColor"
      d="M14 8.5h16a6.5 6.5 0 0 1 6.5 6.5v7.6a6.5 6.5 0 0 1-6.5 6.5H19l-6.2 4c-.6.4-1.3-.2-1.1-.9l1-3.4a6.5 6.5 0 0 1-5.2-6.2V15A6.5 6.5 0 0 1 14 8.5z"
    />
  </svg>
{/if}

<style>
  .logo {
    display: block;
    flex: none;
  }
</style>
