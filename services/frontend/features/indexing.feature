Feature: Search indexing

  Rule: INDEXING-1 Only the production site may appear in search results

    Staging shows the same pages, so a search engine that found it would compete with the real site.

    Scenario Outline: Asking whether to index
      When a robot opens <page> on the <site> site
      Then indexing is <indexing>

      Examples:
        | site       | page         | indexing |
        | production | /            | allowed  |
        | staging    | /            | refused  |
        | production | /mastermind/ | allowed  |
        | staging    | /mastermind/ | refused  |
        | production | /robots.txt  | allowed  |
        | staging    | /robots.txt  | refused  |
