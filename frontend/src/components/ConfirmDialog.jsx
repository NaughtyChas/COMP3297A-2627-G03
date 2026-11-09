import { useCallback, useState } from 'react'
import { AlertDialog, Button } from '@heroui/react'

import { useScreenHidden } from './screenHidden'

/**
 * `const [confirm, dialog] = useConfirm()`: render `dialog`, then `await confirm({ title, body,
 * confirmLabel, cancelLabel, danger })`, which resolves to true or false.
 */
export function useConfirm() {
  const [request, setRequest] = useState(null)
  // The text stays in place while the dialog animates out.
  const [shown, setShown] = useState(null)
  const hidden = useScreenHidden()
  if (request && request !== shown) setShown(request)

  const confirm = useCallback(options => new Promise(resolve => {
    setRequest({ ...options, resolve })
  }), [])

  function settle(answer) {
    request?.resolve(answer)
    setRequest(null)
  }

  const dialog = (
    <AlertDialog.Backdrop isOpen={Boolean(request) && !hidden} isKeyboardDismissDisabled={false} onOpenChange={open => { if (!open) settle(false) }}>
      <AlertDialog.Container size="sm">
        <AlertDialog.Dialog className="lf-confirm">
          <AlertDialog.Header>
            <AlertDialog.Heading>{shown?.title}</AlertDialog.Heading>
          </AlertDialog.Header>
          {shown?.body && <AlertDialog.Body><p>{shown.body}</p></AlertDialog.Body>}
          <AlertDialog.Footer>
            <Button variant="secondary" onPress={() => settle(false)}>{shown?.cancelLabel ?? 'Keep'}</Button>
            <Button variant={shown?.danger ? 'danger' : 'primary'} onPress={() => settle(true)}>{shown?.confirmLabel ?? 'Confirm'}</Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  )
  return [confirm, dialog]
}
