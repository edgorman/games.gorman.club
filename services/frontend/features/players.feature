Feature: Player pages

  Rule: PLAYERS-3 The address /players/me is always the signed-in player's own page

    It is where they change their username, sign out and delete the account.

    Scenario Outline: Opening /players/me
      Given a visitor who <account>
      When they open /players/me
      Then they see <page>

      Examples:
        | account                    | page                       |
        | is signed in as "otter"    | the settings of "otter"    |
        | is signed in as "heron"    | the settings of "heron"    |
        | isn't signed in            | Google's sign-in           |
