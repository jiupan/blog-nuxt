type PageText = string | (() => string)

export function usePageSeo({ title, description }: { title: PageText, description: PageText }) {
  useSeoMeta({
    title, description,
    ogTitle: title, ogDescription: description,
    twitterTitle: title, twitterDescription: description
  })
}
