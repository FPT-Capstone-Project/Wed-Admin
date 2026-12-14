import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { create } from 'zustand'

function load(file, dependencies = {}) {
  const output = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  runInNewContext(output, { exports, require(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency ${name}`)
    return dependencies[name]
  } })
  return exports
}
const policy = load('../src/routes/access-policy.ts', { '../shared/i18n/status/user': { ROLE_OPTIONS: [] } })
const permissions = load('../src/features/auth/permissions.ts')
const authTypes = load('../src/types/auth.ts', { '../features/auth/permissions': permissions })
const tokenRefresh = load('../src/shared/api/token-refresh.ts')
const backendUser = (roleId, roleName) => ({ user_id: 7, email: 'user@example.com',
  full_name: 'Người dùng', role_id: roleId, role_name: roleName, status: 'ACTIVE', phone: null, address: null })

function setup({ user = backendUser(1), cachedUser, token = null, me } = {}) {
  const local = new Map()
  const session = new Map()
  const writes = []
  if (cachedUser) local.set('mcms-user-cache', JSON.stringify(cachedUser))
  if (token) local.set('mcms-access-token', token)
  const storage = {
    getAccessToken: () => local.get('mcms-access-token') ?? session.get('mcms-session-access-token') ?? null,
    getRefreshToken: () => null,
    setTokens(access, refresh, persistence) {
      writes.push({ access, refresh, persistence })
      const target = persistence === 'local' ? local : session
      target.set(persistence === 'local' ? 'mcms-access-token' : 'mcms-session-access-token', access)
      target.set(persistence === 'local' ? 'mcms-refresh-token' : 'mcms-session-refresh-token', refresh)
    },
    clear() {
      for (const map of [local, session]) for (const key of [...map.keys()]) if (key.includes('token')) map.delete(key)
    },
  }
  const { useAuthStore: store } = load('../src/features/auth/store/auth.store.ts', {
    zustand: { create }, '../../../routes/access-policy': policy,
    '../../dashboard/utils/environment-history-snapshot': { clearEnvironmentSnapshot() {} },
    '../../notifications/store/notification.store': { useNotificationStore: { getState: () => ({ reset() {} }) } },
    '../api/auth.api': { authApi: {
      login: async () => ({ user, accessToken: 'access', refreshToken: 'refresh' }),
      me: me ?? (async () => ({ user })), logout: async () => {},
    } },
    '../../../shared/api/token-storage': { tokenStorage: storage },
    '../../../shared/api/persistence': {
      readKey: (key, place) => (place === 'local' ? local : session).get(key) ?? null,
      writeKey(key, value, place) {
        writes.push({ key, value })
        const map = place === 'local' ? local : session
        if (value == null) map.delete(key)
        else map.set(key, value)
      },
      removeKeyEverywhere(key) { local.delete(key); session.delete(key) },
    },
    '../../../shared/api/error-toast': { resetErrorToastCache() {} },
    '../../../shared/api/error': { extractLoginErrorMessage: error => error.message },
    '../../../shared/api/token-refresh': tokenRefresh,
    '../../../shared/api/client': { resetAuthExpiredNotice() {}, setTokenRefreshedListener() {} },
    '../permissions': permissions, '../../../types/auth': authTypes,
  })
  return { store, local, session, writes }
}

for (const [name, user] of [
  ['OPERATOR', backendUser(2)], ['EXPERT', backendUser(4, 'Mushroom Expert')],
  ['CUSTOMER', backendUser(3)], ['unknown', backendUser(99)],
]) {
  for (const rememberMe of [false, true]) test(`${name} login rejected without persisting credentials (remember=${rememberMe})`, async () => {
    const { store, local, session, writes } = setup({ user })
    await assert.rejects(store.getState().login({ email: user.email, password: 'test', rememberMe }),
      { message: policy.WEB_ACCESS_DENIED_MESSAGE })
    assert.equal(store.getState().isAuthenticated, false)
    assert.equal(store.getState().user, null)
    assert.equal(store.getState().accessToken, null)
    assert.equal(store.getState().lastError, policy.WEB_ACCESS_DENIED_MESSAGE)
    assert.equal(local.size + session.size, 0)
    assert.equal(writes.length, 0)
  })
  test(`${name} returned by /users/me clears previous ADMIN credentials`, async () => {
    const { store, local, session } = setup({ user, token: 'previous-token',
      cachedUser: authTypes.backendUserToUiUser(backendUser(1)) })
    assert.equal(await store.getState().hydrate(), false)
    assert.equal(store.getState().isAuthenticated, false)
    assert.equal(store.getState().isHydrating, false)
    assert.equal(local.size + session.size, 0)
  })
}

for (const rememberMe of [false, true]) test(`ADMIN retains login and all permissions (remember=${rememberMe})`, async () => {
  const { store, writes } = setup()
  await store.getState().login({ email: 'user@example.com', password: 'test', rememberMe })
  assert.equal(store.getState().isAuthenticated, true)
  assert.equal(store.getState().user.role, 'ADMIN')
  assert.deepEqual([...store.getState().user.permissions], [...permissions.ALL_PERMISSIONS])
  assert.equal(writes[0].persistence, rememberMe ? 'local' : 'session')
})

test('cached ADMIN must hydrate; cached non-ADMIN is discarded immediately', async () => {
  const admin = setup({ cachedUser: authTypes.backendUserToUiUser(backendUser(1)), token: 'cached' })
  assert.equal(admin.store.getState().isAuthenticated, false)
  assert.equal(await admin.store.getState().hydrate(), true)
  for (const role of [2, 3, 99]) {
    const denied = setup({ cachedUser: authTypes.backendUserToUiUser(backendUser(role)), token: 'cached' })
    assert.equal(denied.local.size, 0)
    assert.equal(denied.store.getState().isAuthenticated, false)
  }
})

test('late hydrate cannot restore a session after rejection/logout', async () => {
  let resolveMe
  const { store, local } = setup({ token: 'cached', me: () => new Promise(resolve => { resolveMe = resolve }) })
  const pending = store.getState().hydrate()
  store.getState().rejectWebAccess()
  resolveMe({ user: backendUser(1) })
  assert.equal(await pending, false)
  assert.equal(local.size, 0)
  assert.equal(store.getState().isAuthenticated, false)
})

test('policy rejects every other role even if explicitly allowed by a caller', () => {
  for (const roles of [policy.ADMIN_ONLY, policy.WEB_ROLES, policy.ADMIN_AND_EXPERT, policy.ADMIN_AND_OPERATOR]) {
    assert.deepEqual([...roles], ['ADMIN'])
  }
  for (const role of ['OPERATOR', 'EXPERT', 'CUSTOMER', 'unknown', null]) {
    assert.equal(policy.isRoleAllowed(['ADMIN', role], role), false)
  }
  assert.equal(policy.isRoleAllowed(policy.WEB_ROLES, policy.normalizeRole('admin')), true)
})

test('ADMIN sidebar retains every configured menu entry; other roles get none', () => {
  const navigation = load('../src/app/layouts/navigation-items.ts')
  const { buildMenuItems } = load('../src/app/layouts/navigation-menu.tsx', {
    './navigation-items': navigation, 'react/jsx-runtime': { jsx: () => null, jsxs: () => null }, 'lucide-react': {},
  })
  assert.deepEqual(buildMenuItems(true).flatMap(group => group.children.map(item => item.key)),
    navigation.MENU_GROUPS.flatMap(group => group.items.map(item => item.key)))
  assert.equal(buildMenuItems(false).length, 0)
})

for (const [file, exportName, storeImport] of [
  ['../src/routes/RoleGuard.tsx', 'RoleGuard', '../features/auth/store/auth.store'],
  ['../src/app/router/guards/AuthGuard.tsx', 'AuthGuard', '../../../features/auth/store/auth.store'],
]) test(`${exportName} redirects non-ADMIN before rendering protected content and clears session in effect`, () => {
  for (const role of ['OPERATOR', 'EXPERT', 'CUSTOMER', 'unknown', null]) {
    const effects = []
    let rejected = 0
    const state = { isAuthenticated: true, accessToken: 'old', isHydrating: false,
      user: role ? { role } : null, rejectWebAccess: () => { rejected += 1 } }
    const dependencies = {
      react: { useEffect: effect => effects.push(effect) },
      'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
      antd: { Spin: 'Spin', Result: 'Result' },
      'react-router-dom': { Navigate: 'Navigate', Outlet: 'Outlet', useLocation: () => ({ pathname: '/rooms' }) },
      [storeImport]: { useAuthStore: selector => selector(state) },
      './access-policy': policy, '../../../routes/access-policy': policy,
    }
    const guard = load(file, dependencies)[exportName]
    const result = guard({ children: 'protected content', allowedRoles: policy.ADMIN_ONLY })
    assert.equal(result.type, 'Navigate')
    assert.equal(result.props.to, '/login')
    assert.equal(rejected, 0, 'must not mutate auth during render')
    effects.forEach(effect => effect())
    assert.equal(rejected, 1)
    state.user = { role: 'ADMIN' }
    assert.equal(guard({ children: 'protected content', allowedRoles: policy.ADMIN_ONLY }), 'protected content')
  }
})
