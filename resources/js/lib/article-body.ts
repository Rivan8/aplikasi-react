// Shared by the visual editor and the published article.
export const articleBodyClass = [
    'overflow-x-auto break-words text-base leading-8 text-foreground',
    '[&_p]:my-3 [&_h1]:my-5 [&_h1]:text-4xl [&_h1]:font-bold',
    '[&_h2]:my-4 [&_h2]:text-3xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-2xl [&_h3]:font-bold',
    '[&_h4]:text-xl [&_h4]:font-bold [&_h5]:text-lg [&_h5]:font-bold [&_h6]:font-bold',
    '[&_ol:not([type])]:list-decimal [&_ul:not([type])]:list-disc [&_ol]:pl-7 [&_ul]:pl-7',
    '[&_blockquote]:my-5 [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:pl-5',
    '[&_a]:text-primary [&_a]:underline [&_hr]:my-4 [&_pre]:whitespace-pre-wrap',
    '[&_table]:border-collapse [&_td]:border [&_th]:border [&_td]:px-2 [&_th]:px-2',
].join(' ');
