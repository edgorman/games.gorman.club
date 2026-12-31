Feature: Accounts

  Rule: ACCOUNTS-1 A username belongs to one account, whatever its case

    The first sign-in gives a random one, so nobody's real name is ever shown. It can be changed, but
    never to "me", which is every player's own page (PLAYERS-3).

    Scenario: The first sign-in
      When ann signs in on a phone
      Then ann's username is three random words

    Scenario: Signing in again keeps the username
      Given ann has the username "otter"
      When ann signs in on a laptop
      Then ann's username is "otter"

    Scenario Outline: Choosing a username
      Given bob has the username "Kestrel"
      And ann has the username "otter"
      When ann asks for the username "<wanted>"
      Then the answer is "<answer>"
      And ann's username is "<username>"

      Examples:
        | wanted            | answer                                                  | username |
        | heron             | ok                                                      | heron    |
        | Otter             | ok                                                      | Otter    |
        | kestrel           | username already taken                                  | otter    |
        | me                | username is reserved                                    | otter    |
        | ME                | username is reserved                                    | otter    |
        | ab                | username must be 3 characters or more                   | otter    |
        | a b c             | username must contain only letters, digits, and hyphens | otter    |
        | shit-otter        | username is not allowed                                 | otter    |
        | sh1t-otter        | username is not allowed                                 | otter    |

    Scenario: A username given up is free
      Given ann has the username "otter"
      And bob has the username "kestrel"
      When ann asks for the username "heron"
      And bob asks for the username "otter"
      Then the answer is "ok"

  Rule: ACCOUNTS-2 Deleting an account erases everything it owns

    Nothing the account saved may outlive it, and its username is free again.

    Scenario: Ann leaves
      Given ann has the username "otter"
      And bob has the username "kestrel"
      And ann signs in on a laptop
      When ann deletes the account
      Then nothing of ann's is stored
      And ann is signed out on the phone
      And ann is signed out on the laptop
      When bob asks for the username "otter"
      Then the answer is "ok"

    Scenario: Results and the player's page go too
      Given ann has the username "otter"
      And it is "12:00" UTC on 5 January
      And ann sends 3 guesses for the Letter Rip of 5 January
      And ann turns the page on
      When ann deletes the account
      Then nothing of ann's is stored
      When a visitor opens the page of "otter"
      Then the answer is "no such player"

    Scenario: Deleting erases the account from other people's groups
      Given it is "12:00" UTC on 5 January
      And ben starts the group "Sundays" on 5 January
      And ann joins "Sundays" on 5 January
      And ann begins the "it-hertz" daily of 5 January
      And ann sends 3 guesses for the Letter Rip of 5 January
      When ann deletes the account
      Then nothing of ann's is stored
      And ben sees that "Sundays" holds ben

    Scenario: Coming back is a new start
      Given ann has the username "otter"
      When ann deletes the account
      And ann signs in on a phone
      Then ann's username is three random words

  Rule: ACCOUNTS-3 Nobody else sees a player's email, real name or Google account

    The email and the real name aren't saved at all.

    Scenario: What an account shows
      When ann signs in on a phone
      Then the answer holds only a username

  Rule: ACCOUNTS-4 A player stays signed in until 90 days after their last visit

    Signing out on one device leaves the others signed in.

    Scenario Outline: Coming back after a while
      Given ann signs in on a phone
      When <days> days pass
      Then ann is signed <state> on the phone

      Examples:
        | days | state |
        | 89   | in    |
        | 91   | out   |

    Scenario: Every visit starts the 90 days again
      Given ann signs in on a phone
      When 89 days pass
      And ann visits on the phone
      And 89 days pass
      Then ann is signed in on the phone

    Scenario: Signing out on one device
      Given ann signs in on a phone
      And ann signs in on a laptop
      When ann signs out on the phone
      Then ann is signed out on the phone
      And ann is signed in on the laptop
