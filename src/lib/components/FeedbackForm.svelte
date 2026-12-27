<script>
  import { afterNavigate, replaceState } from "$app/navigation";
  import Button from "#lib/components/ui/Button.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { sendFeedback } from "#lib/feedback.js";
  import { forum } from "#lib/menu.js";

  const KINDS = [
    { value: "price", label: "Wrong price" },
    { value: "idea", label: "Idea" },
    { value: "broken", label: "Something is broken" },
    { value: "other", label: "Other" },
  ];
  const MAX_LENGTH = 1000;
  const ERRORS = {
    failed: "Your message was not sent. Please try again.",
    "too many": "There were too many messages. Please try again tomorrow.",
    "no key":
      "This browser could not create or store a key to sign your message. Please allow this site to store data, or use another browser.",
  };

  let section;
  let kind = $state("price");
  let message = $state("");
  let item = $state("");
  let website = $state("");
  /** @type {"" | "sending" | "sent" | keyof typeof ERRORS} */
  let status = $state("");
  let left = $derived(MAX_LENGTH - message.length);

  // A link can fill in the form, like /about#feedback&kind=idea&message=Hello.
  // Servers do not get this part of an address.
  afterNavigate(() => {
    const link = new URLSearchParams(location.hash.slice(1));
    if (!link.has("feedback")) return;
    if (KINDS.some(({ value }) => value === link.get("kind")))
      kind = link.get("kind");
    message = link.get("message")?.slice(0, MAX_LENGTH) ?? message;
    item = link.get("item")?.slice(0, 100) ?? item;
    // only once, so that a reload does not bring it back
    replaceState("#feedback", {});
    // SvelteKit does not find the section if more than its ID is in the address
    section.focus({ preventScroll: true });
    section.scrollIntoView();
  });

  async function send() {
    status = "sending";
    const feedback = { kind, message, item: item || undefined };
    status = await sendFeedback(feedback, website).catch(() => "failed");
  }
</script>

<section id="feedback" tabindex="-1" bind:this={section}>
  <h2>Feedback</h2>
  <p>
    Messages are read, but not answered. Please leave out personal details. For
    a conversation, use the <a href={forum.href}>forum thread</a>.
  </p>
  <p>
    Your message is signed with <a href="/personal#sign">your key</a>, so we can
    see which messages and uploads come from the same key, but not who you are.
  </p>

  <div role="status">
    {#if status === "sent"}<b>Thanks, we read this.</b>{/if}
  </div>

  {#if status !== "sent"}
    <form>
      <Select label="What is it about?" options={KINDS} bind:value={kind} />
      {#if item}
        <div class="item">
          <span>Item: <b>{item}</b></span>
          <Button onclick={() => (item = "")}>Remove item</Button>
        </div>
      {/if}
      <label for="feedback-message">Your message</label>
      <textarea
        class="form-control"
        id="feedback-message"
        rows="5"
        maxlength={MAX_LENGTH}
        readonly={status === "sending"}
        bind:value={message}
      ></textarea>
      <!-- only bots find this and fill it in -->
      <textarea name="website" aria-label="Website" hidden bind:value={website}
      ></textarea>
      {#if left <= 100}<small>{left} characters left</small>{/if}
      {#if ERRORS[status]}
        <div class="alert alert-danger" role="alert">{ERRORS[status]}</div>
      {/if}
      <Button
        look="primary"
        click="send_feedback"
        disabled={!message.trim() || status === "sending"}
        onclick={send}
      >
        {status === "sending"
          ? "Sending..."
          : ERRORS[status]
            ? "Try again"
            : "Send"}
      </Button>
    </form>
  {/if}
</section>

<style>
  section {
    max-width: 46rem;
    margin-top: 2rem;
    outline: 0;
  }
  form {
    display: grid;
    justify-items: start;
    gap: 0.5rem;
  }
  .item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
  }
  small {
    color: var(--owl-quiet-text);
  }
  .alert {
    margin: 0;
  }
</style>
