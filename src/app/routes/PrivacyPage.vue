<template>
  <article class="mx-auto flex max-w-[68ch] flex-col gap-6">
    <h1 class="font-expanded text-3xl md:text-4xl">Privacy</h1>
    <p class="text-lg">
      FrameCraft runs entirely in your browser. There is no account, no server of ours and nothing
      to upload to.
    </p>
    <section aria-labelledby="stored" class="flex flex-col gap-2">
      <h2 id="stored" class="text-xl">What is stored, and where</h2>
      <ul class="flex list-disc flex-col gap-1.5 pl-5">
        <li>
          Recordings are written to this browser's private file storage (OPFS) while you record.
        </li>
        <li>Project names, edits and presets are kept in this browser's database (IndexedDB).</li>
        <li>Your theme choice is kept in local storage.</li>
      </ul>
    </section>
    <section aria-labelledby="sent" class="flex flex-col gap-2">
      <h2 id="sent" class="text-xl">What is sent</h2>
      <p>
        Nothing. There are no cookies, no analytics and no crash reports. Exported videos are saved
        to your computer through the browser's own download.
      </p>
    </section>
    <section aria-labelledby="delete" class="flex flex-col gap-2">
      <h2 id="delete" class="text-xl">Deleting everything</h2>
      <p>
        Delete projects one by one from the project list, or clear this site's data in the browser's
        settings to remove every recording at once.
      </p>
    </section>
  </article>
</template>
