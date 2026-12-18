import assert from 'node:assert/strict';
import {
  FAIRY_SUPPORT_CONFIG,
  getFairySupportState,
  resolveSafeSupportUrl,
} from '../supportConfig';

// 1) 기본 설정은 공식 Fairy 후원 페이지(https://fairy.hada.io/@kpbgm2027)로 활성화되어 있어야 함
{
  assert.equal(FAIRY_SUPPORT_CONFIG.providerName, 'Fairy');
  assert.equal(FAIRY_SUPPORT_CONFIG.enabled, true);
  assert.equal(FAIRY_SUPPORT_CONFIG.supportUrl, 'https://fairy.hada.io/@kpbgm2027');
  const state = getFairySupportState();
  assert.equal(state.enabled, true);
  assert.equal(state.canOpenExternal, true);
  assert.equal(state.safeSupportUrl, 'https://fairy.hada.io/@kpbgm2027');
}

// 2) URL이 설정되어 있어도 enabled=false이면 외부 연결이 비활성화되어야 함
{
  const state = getFairySupportState({
    ...FAIRY_SUPPORT_CONFIG,
    enabled: false,
    supportUrl: 'https://fairy.example.com/kpb-gm-2027',
  });
  assert.equal(state.canOpenExternal, false);
  assert.equal(state.safeSupportUrl, null);
}

// 3) enabled=true여도 비정상/비-HTTPS URL은 차단되어야 함
{
  assert.equal(resolveSafeSupportUrl(''), null);
  assert.equal(resolveSafeSupportUrl('http://fairy.example.com/donate'), null);
  assert.equal(resolveSafeSupportUrl('javascript:alert(1)'), null);
  assert.equal(resolveSafeSupportUrl('not-a-url'), null);

  const state = getFairySupportState({
    ...FAIRY_SUPPORT_CONFIG,
    enabled: true,
    supportUrl: 'http://insecure.example.com/fairy',
  });
  assert.equal(state.canOpenExternal, false);
  assert.equal(state.safeSupportUrl, null);
}

// 4) enabled=true + 유효한 HTTPS URL일 때만 외부 Fairy 연결이 활성화됨
{
  const state = getFairySupportState({
    ...FAIRY_SUPPORT_CONFIG,
    enabled: true,
    supportUrl: 'https://fairy.example.com/kpb-gm-2027',
  });
  assert.equal(state.enabled, true);
  assert.equal(state.canOpenExternal, true);
  assert.equal(state.safeSupportUrl, 'https://fairy.example.com/kpb-gm-2027');
}

console.log('supportConfig.test.ts PASSED');
