<script>
  import { afterNavigate, replaceState } from "$app/navigation";
  import { track } from "#lib/analytics.js";
  import Button from "#lib/components/ui/Button.svelte";
  import CloseButton from "#lib/components/ui/CloseButton.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { KINDS, MAX_LENGTH, sendFeedback } from "#lib/feedback.js";
  import { forum } from "#lib/menu.js";

  const EMPTY = { kind: "", message: "", item: "" };
  const ERRORS = {
    failed: "Your message was not sent. Please try again.",
    "too many": "There were too many messages. Please try again tomorrow.",
    clock:
      "Your message was not sent, because the clock of your device is more than a day off. Please set its date and time, and try again.",
    "no key":
      "This browser could not create or store a key to sign your message. Please allow this site to store data, or use another browser.",
  };

  let dialog;
  let form = $state({ ...EMPTY });
  // the message of the link, until people change it
  let suggested = "";
  let website = $state("");
  /** @type {"" | "sending" | "sent" | keyof typeof ERRORS} */
  let status = $state("");
  let left = $derived(MAX_LENGTH.message - form.message.length);

  /** Open the form if this is the end of a link to it, see FeedbackLink. */
  function open(hash) {
    const link = new URLSearchParams(hash.slice(1));
    if (!link.has("feedback")) return false;
    if (status !== "sending") {
      status = "";
      // people keep what they wrote, but not a suggestion
      if (form.message === suggested) {
        suggested = link.get("message")?.slice(0, MAX_LENGTH.message) ?? "";
        form = { ...EMPTY, message: suggested };
      }
      const kind = link.get("kind");
      if (KINDS.some(({ value }) => value === kind)) form.kind = kind;
      form.item = link.get("item")?.slice(0, MAX_LENGTH.item) || form.item;
    }
    // browsers from before 2022 do not have dialogs
    if (dialog.showModal) dialog.showModal();
    else location.href = forum.href;
    return true;
  }

  // the address stays the same, so the back button does not know the form
  function onclick(event) {
    const link = event.target.closest?.("a");
    if (!link?.hash.startsWith("#feedback")) return;
    event.preventDefault();
    // a menu closes, so later the focus goes back to what opens it
    link.closest("details")?.querySelector("summary").focus();
    open(link.hash);
  }

  // people can also come from another site, or change the address
  function readAddress() {
    if (dialog.open) dialog.close();
    if (open(location.hash))
      replaceState(location.pathname + location.search, {});
  }
  afterNavigate(readAddress);

  async function send() {
    status = "sending";
    status = await sendFeedback(form, website).catch(() => "failed");
    if (status !== "sent") return;
    form = { ...EMPTY };
    suggested = "";
    track("feedback_sent", {});
  }
</script>

<svelte:window onclickcapture={onclick} onhashchange={readAddress} />

<dialog
  bind:this={dialog}
  aria-labelledby="feedback-title"
  onclick={({ target }) => target === dialog && dialog.close()}
>
  <div class="content">
    <div class="top">
      <h2 id="feedback-title">Feedback</h2>
      <CloseButton onclick={() => dialog.close()} />
    </div>
    <p>
      Ideas, problems and kind words are all welcome. Messages are read, but not
      answered. For a conversation, use the
      <a href={forum.href}>forum thread</a>.
    </p>
    <div role="status">
      {#if status === "sent"}<b>Thanks, your message was sent.</b>{/if}
    </div>
    {#if status !== "sent"}
      <Select
        label="What is it about?"
        options={[{ value: "", label: "Please choose" }, ...KINDS]}
        bind:value={form.kind}
      />
      {#if form.item}
        <div class="item">
          <span>Item: <b>{form.item}</b></span>
          <Button onclick={() => (form.item = "")}>Remove item</Button>
        </div>
      {/if}
      <label for="feedback-message">Your message</label>
      <textarea
        class="form-control"
        id="feedback-message"
        rows="4"
        maxlength={MAX_LENGTH.message}
        readonly={status === "sending"}
        bind:value={form.message}
      ></textarea>
      <!-- only bots find this and fill it in -->
      <textarea name="website" aria-label="Website" hidden bind:value={website}
      ></textarea>
      {#if left <= 100}<small>{left} characters left</small>{/if}
      <small>
        Please leave out personal details. Your message is signed with
        <a href="/personal#sign">your key</a>, like your uploads. We also get
        the address of this page, your browser and the size of the window.
      </small>
      {#if ERRORS[status]}
        <div class="alert alert-danger m-0" role="alert">{ERRORS[status]}</div>
      {/if}
      <Button
        look="primary"
        disabled={!form.kind || !form.message.trim() || status === "sending"}
        onclick={send}
      >
        {status === "sending"
          ? "Sending..."
          : ERRORS[status]
            ? "Try again"
            : "Send"}
      </Button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: 34rem;
    padding: 0;
    border: 1px solid var(--owl-line);
    border-radius: var(--bs-border-radius);
    background: var(--owl-table-row);
    color: inherit;
    font-family: var(--owl-font);
  }
  /* for browsers that do not know dialogs */
  dialog:not([open]) {
    display: none;
  }
  dialog::backdrop {
    background: var(--owl-hover-box);
    opacity: 0.7;
  }
  .content {
    display: grid;
    justify-items: start;
    gap: 0.5rem;
    padding: 1rem;
  }
  .top,
  .item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .item :global(.btn) {
    flex-shrink: 0;
  }
  .top {
    justify-content: space-between;
    width: 100%;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  p {
    margin: 0;
  }
  small {
    color: var(--owl-quiet-text);
  }
  /* at the top, because the keyboard of a phone covers the other end */
  @media (max-width: 767.98px) {
    dialog {
      width: 100%;
      max-width: none;
      max-height: 100vh;
      max-height: 100dvh;
      margin: 0;
      padding-top: env(safe-area-inset-top);
      border-width: 0 0 1px;
      border-radius: 0;
    }
  }
</style>
