<?php

namespace App\Support;

use DOMDocument;
use DOMXPath;
use HTMLPurifier;
use HTMLPurifier_Config;

class ArticleHtml
{
    public static function clean(string $html): string
    {
        $config = HTMLPurifier_Config::createDefault();
        $config->set('Cache.DefinitionImpl', null);
        $config->set('HTML.Doctype', 'HTML 4.01 Transitional');
        $config->set('HTML.AllowedElements', explode(' ', 'p div span br hr h1 h2 h3 h4 h5 h6 blockquote pre code b strong em i u s strike del sub sup font a ol ul li dl dt dd table caption thead tbody tfoot tr th td'));
        $config->set('HTML.AllowedAttributes', [
            '*.style', '*.dir', '*.align', 'a.href', 'a.title', 'font.color', 'font.face', 'font.size',
            'ol.start', 'ol.type', 'ul.type', 'li.value', 'li.type', 'td.colspan', 'td.rowspan', 'th.colspan', 'th.rowspan',
        ]);
        $config->set('CSS.AllowedProperties', explode(' ', 'font-family font-size font-weight font-style color background-color text-align text-decoration vertical-align line-height list-style-type white-space margin-left padding-left text-indent border border-color border-style border-width'));
        $config->set('URI.AllowedSchemes', ['https' => true, 'http' => true, 'mailto' => true]);

        return (new HTMLPurifier($config))->purify(self::normalizeDocumentMarkup($html));
    }

    private static function normalizeDocumentMarkup(string $html): string
    {
        if (! str_contains($html, 'docs-internal-guid-') && ! str_contains($html, 'MsoHeading') && ! str_contains($html, '[if !supportLists]')) {
            return $html;
        }

        // Word may put the visible number or bullet inside an Office-only comment.
        $html = preg_replace('/<!--\[if !supportLists\]>(.*?)<!\[endif\]-->/is', '$1', $html) ?? $html;

        // Docs wraps whole documents in an inline bold element, even around lists and tables.
        $document = new DOMDocument;
        $document->loadHTML('<meta charset="utf-8"><body>'.$html.'</body>', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        $xpath = new DOMXPath($document);
        foreach ($xpath->query('//b[starts-with(@id, "docs-internal-guid-")]') as $wrapper) {
            $parent = $wrapper->parentNode;
            while ($wrapper->firstChild) {
                $parent->insertBefore($wrapper->firstChild, $wrapper);
            }
            $parent->removeChild($wrapper);
        }

        foreach ($xpath->query('//p[@class]') as $paragraph) {
            if (! preg_match('/(?:^|\s)MsoHeading([1-6])(?:\s|$)/', $paragraph->getAttribute('class'), $heading)) {
                continue;
            }

            $title = $document->createElement('h'.$heading[1]);
            $title->setAttribute('style', $paragraph->getAttribute('style'));
            while ($paragraph->firstChild) {
                $title->appendChild($paragraph->firstChild);
            }
            $paragraph->parentNode->replaceChild($title, $paragraph);
        }

        $body = $document->getElementsByTagName('body')->item(0);

        return $body ? implode('', array_map(fn ($node) => $document->saveHTML($node), iterator_to_array($body->childNodes))) : $html;
    }
}
