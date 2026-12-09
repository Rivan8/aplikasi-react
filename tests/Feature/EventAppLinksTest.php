<?php

test('event link verification documents are publicly readable by the mobile platforms', function () {
    $fingerprint = implode(':', array_fill(0, 32, 'AB'));
    $appId = 'ABCDE12345.com.elshaddai.escpcs';
    config([
        'services.app_links.android_sha256' => strtolower($fingerprint),
        'services.app_links.apple_app_id' => $appId,
    ]);

    $this->get('/.well-known/assetlinks.json')->assertOk()
        ->assertJsonPath('0.target.package_name', 'com.elshaddai.escpcs')
        ->assertJsonPath('0.target.sha256_cert_fingerprints.0', $fingerprint);
    $this->get('/.well-known/apple-app-site-association')->assertOk()
        ->assertJsonPath('applinks.details.0.appIDs.0', $appId)
        ->assertJsonPath('applinks.details.0.components.0./', '/my/events/*');
});

test('unconfigured platforms do not publish signing identities', function () {
    config(['services.app_links.android_sha256' => null, 'services.app_links.apple_app_id' => null]);

    $this->get('/.well-known/assetlinks.json')->assertNotFound();
    $this->get('/.well-known/apple-app-site-association')->assertNotFound();
});
