import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LoginScreen } from './LoginScreen'

describe('LoginScreen', () => {
  it('envía mail y contraseña y muestra error genérico si falla', async () => {
    const user = userEvent.setup()
    const onSignIn = vi.fn().mockResolvedValue({ error: new Error('Invalid login') })

    render(<LoginScreen onSignIn={onSignIn} />)

    await user.type(screen.getByLabelText('Mail'), 'staff@local.test')
    await user.type(screen.getByLabelText('Contraseña'), 'incorrecta')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(onSignIn).toHaveBeenCalledWith('staff@local.test', 'incorrecta')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos iniciar sesión. Revisá el mail y la contraseña.',
    )
  })
})
