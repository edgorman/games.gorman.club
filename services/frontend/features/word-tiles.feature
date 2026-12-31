Feature: Word Tiles

  Rule: TILES-1 A turn counts only if every word it makes is in the word list

    A refused turn costs nothing: the player changes it and tries again.

    Scenario Outline: The first word of a game
      Given a new game of Word Tiles
      When the player puts <word> through the middle
      Then the turn is <result>

      Examples:
        | word | result  |
        | CAT  | played  |
        | TCA  | refused |

    Scenario: A second word that doesn't join the first
      Given a game of Word Tiles with CAT through the middle
      When the next player puts DOG in the top corner
      Then the turn is refused

  Rule: TILES-2 The game ends when a hand and the bag are both empty, or when everyone passes or swaps twice in a row

    Tiles still in a hand are taken off its score, and whoever emptied theirs gets them.

    Scenario: Playing the last tiles
      Given a game of Word Tiles with an empty bag, where one player holds CAT and the other holds Q
      When the player with CAT plays it
      Then the game is over
      And the player with Q has lost 10 points to the other

    Scenario Outline: Two players who only pass
      Given a new game of Word Tiles
      When <turns> turns in a row are passed
      Then the game is <state>

      Examples:
        | turns | state    |
        | 3     | still on |
        | 4     | over     |

  Rule: TILES-3 Everyone's daily has the same bag of tiles

    Scenario: Two people who open the same daily
      Given two games of Word Tiles for the same day
      Then both start with the same hands and the same bag

  Rule: TILES-4 A player can poke whoever's turn it is, once a turn

    Scenario Outline: Poking a friend
      Given a new game of Word Tiles
      When <who> pokes, having <before>
      Then the poke is <result>

      Examples:
        | who                      | before                 | result  |
        | the player who is next   | not poked yet          | refused |
        | the player who is waiting | not poked yet         | sent    |
        | the player who is waiting | poked in this turn    | refused |
        | the player who is waiting | poked in an earlier turn | sent |

  Rule: TILES-5 The players at a game can send each other short messages

    Scenario Outline: Who can read and write them
      Given a new game of Word Tiles
      When <who> sends a message
      Then the players <result> it

      Examples:
        | who       | result    |
        | a player  | see       |
        | a watcher | don't see |

    Scenario: A long message is cut short
      Given a new game of Word Tiles
      When a player sends a message of 200 letters
      Then the players see its first 140

    Scenario: Only a player's latest messages are kept
      Given a new game of Word Tiles
      When a player sends 25 messages
      Then the players see the last 20 of them, oldest first
