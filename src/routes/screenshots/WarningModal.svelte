<script lang="ts">
  import Button from "#lib/components/ui/Button.svelte";
  import CloseButton from "#lib/components/ui/CloseButton.svelte";
  interface Props {
    header?: string;
    body?: string;
    onClick?: any;
  }

  let { header = "", body = "", onClick = () => {} }: Props = $props();

  let open = $state(false);
  const toggle = () => {
    open = !open;
    document.body.style.overflow = open ? "hidden" : "";
  };
</script>

<Button onclick={toggle}>{header}</Button>

{#if open}
  <div class="modal d-block" tabindex="-1" role="dialog">
    <div class="modal-dialog" role="document">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title">{header}</h5>
          <CloseButton onclick={toggle} />
        </div>
        <div class="modal-body">
          <p>{body}</p>
        </div>
        <div class="modal-footer">
          <Button
            look="primary"
            onclick={() => {
              toggle();
              onClick();
            }}>Yes</Button
          >
          <Button onclick={toggle}>Cancel</Button>
        </div>
      </div>
    </div>
  </div>
  <div class="modal-backdrop show"></div>
{/if}
