Feature: Pages for trying things out

  Rule: STAGING-1 A page marked staging only can't be opened in production

    Production runs the same files as staging, so the page is there and has to be refused.

    Scenario Outline: Opening a page that is staging only
      When someone opens /room-demo/ on the <site> site
      Then they get <page>

      Examples:
        | site       | page        |
        | staging    | the page    |
        | production | the hub     |
