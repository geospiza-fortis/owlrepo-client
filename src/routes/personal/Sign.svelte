<script>
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import { signMessage, verifyMessage } from "#lib/token.js";

  let plaintext = $state();
  let ciphertext = $state();
  let signedArea = $state();

  let signed = $derived(plaintext ? signMessage(plaintext) : null);
  let verified = $derived(
    ciphertext ? verifyMessage(JSON.parse(ciphertext)) : null,
  );
</script>

<h3>Sign</h3>

<p>Sign messages using your private key.</p>

<form>
  <div class="form-group">
    <label for="message">Message</label>
    <textarea class="form-control" id="message" rows="3" bind:value={plaintext}
    ></textarea>
  </div>
  {#if signed}
    {#await signed then data}
      <div class="form-group">
        <label for="signed-message">Signed Message</label>
        <textarea
          class="form-control"
          id="signed-message"
          rows="3"
          bind:this={signedArea}
          value={JSON.stringify(data)}
        ></textarea>
      </div>
      <div class="mt-2">
        <CopyButton
          copy={() => navigator.clipboard.writeText(signedArea.value)}
        />
      </div>
    {/await}
  {/if}
</form>

<h3>Verify</h3>

<p>Verify and display the contents of a message.</p>

<form>
  <div class="form-group">
    <label for="signed">Signed Message</label>
    <textarea class="form-control" id="signed" rows="3" bind:value={ciphertext}
    ></textarea>
  </div>
  {#if verified}
    {#await verified then data}
      <div class="form-group">
        Signed by <code class="text-break">{data.thumbprint}</code>
      </div>
      <div class="form-group">
        <label for="verified-message">Verified Message</label>
        <textarea
          class="form-control"
          id="verified-message"
          rows="3"
          value={data.payload}
        ></textarea>
      </div>
    {/await}
  {/if}
</form>
