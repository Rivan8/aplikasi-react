<?php

use App\Support\ArticleHtml;

it('retains article structure and inline formatting from document editors', function () {
    $html = <<<'HTML'
    <h1>Judul utama</h1><h4>Bagian</h4>
    <p class="MsoNormal" style="text-align:center"><strong>Tebal</strong> dan <em>miring</em></p>
    <ol start="3"><li><span style="font-weight:700;color:#225588;text-decoration:underline">Catatan</span><ul><li>Anak</li></ul></li></ol>
    <table><tbody><tr><td colspan="2">Ringkasan</td></tr></tbody></table>
    HTML;

    expect(ArticleHtml::clean($html))
        ->toContain('<h1>Judul utama</h1>', '<h4>Bagian</h4>', 'text-align:center', '<strong>Tebal</strong>', '<em>miring</em>',
            '<ol start="3">', 'font-weight:700', 'color:#225588', 'text-decoration:underline', '<ul><li>Anak</li></ul>', '<td colspan="2">');
});

it('preserves lists inside the Google Docs clipboard wrapper', function () {
    $html = '<b id="docs-internal-guid-example" style="font-weight:normal"><h1>Judul</h1><ol><li><p>Satu</p></li></ol></b>';

    expect(ArticleHtml::clean($html))->toContain('<h1>Judul</h1>', '<ol><li><p>Satu</p></li></ol>');
});

it('retains Word heading styles and conditional list markers', function () {
    $html = '<p class="MsoHeading1">Judul</p><p><!--[if !supportLists]><span>2. </span><![endif]-->Kedua</p>';

    expect(ArticleHtml::clean($html))->toContain('<h1>Judul</h1>', '2. ', 'Kedua');
});
