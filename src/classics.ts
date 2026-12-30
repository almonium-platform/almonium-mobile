// Dialogue checked against the Project Gutenberg texts identified by source below.
export const classics = [
  {
    title: 'Pride and Prejudice', author: 'Jane Austen', source: 1342,
    scenes: [
      ['A mother wants her husband to pay a visit.', 'A rich bachelor has rented a nearby estate.'],
      ['A man dances only twice at an assembly.', 'He dismisses a nearby woman as merely tolerable.'],
      ['A young woman arrives with muddy skirts.', 'She walked to see her sister, who fell ill after riding in the rain.'],
    ],
    cast: ['Charlotte Lucas', 'Elizabeth Bennet', 'Mr Collins', 'Jane Bennet'],
    quote: 'Happiness in marriage is entirely a matter of chance.',
    link: 'Who accepts a proposal that Elizabeth Bennet has already turned down?',
  },
  {
    title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', source: 11,
    scenes: [
      ['A girl considers making a chain of daisies.', 'A passing animal takes a watch from its waistcoat.'],
      ['Someone finds an empty jar of orange marmalade.', 'There is time to put it back on a shelf during a very long fall.'],
      ['A tiny golden key fits a hidden door.', 'A bottle on the table promises a way to fit through it.'],
    ],
    cast: ['The Cheshire Cat', 'Alice', 'The White Rabbit', 'The Hatter'],
    quote: 'we’re all mad here.',
    link: 'Who directs Alice towards both the Hatter and the March Hare?',
  },
  {
    title: 'Frankenstein', author: 'Mary Shelley', source: 84,
    scenes: [
      ['A traveller writes home about his longing for a friend.', 'His ship is bound for the North Pole.'],
      ['A distant figure crosses the ice on a sledge.', 'The sailors are astonished by the driver’s enormous size.'],
      ['A dying stranger hesitates to accept a rescue.', 'First he asks which way the ship is heading across the ice.'],
    ],
    cast: ['The creature', 'Victor Frankenstein', 'Robert Walton', 'Henry Clerval'],
    quote: 'I ought to be thy Adam',
    link: 'Who secretly helps the De Lacey family by collecting firewood?',
  },
  {
    title: 'Treasure Island', author: 'Robert Louis Stevenson', source: 120,
    scenes: [
      ['A stranger rolls a heavy chest up to an inn.', 'A scar crosses his cheek and he asks for rum.'],
      ['A boy earns money by keeping watch.', 'He must report the arrival of a seafaring man with one leg.'],
      ['A doctor continues talking despite a threat.', 'His opponent is a drunken sailor with a knife at the inn.'],
    ],
    cast: ['Captain Flint the parrot', 'Long John Silver', 'Jim Hawkins', 'Ben Gunn'],
    quote: 'Pieces of eight! Pieces of eight!',
    link: 'Who rides on Silver’s shoulder and shares a name with a dead pirate captain?',
  },
  {
    title: 'The Adventures of Tom Sawyer', author: 'Mark Twain', source: 74,
    scenes: [
      ['An aunt looks behind a door for a missing boy.', 'Jam on his hands and mouth gives him away.'],
      ['A boy’s shirt collar is inspected at supper.', 'His half-brother notices the thread is the wrong colour.'],
      ['A boy trades an apple for the privilege of doing a chore.', 'By afternoon a fence has several coats of whitewash.'],
    ],
    cast: ['Tom Sawyer', 'Ben Rogers', 'Aunt Polly', 'Huckleberry Finn'],
    quote: 'What do you call work?',
    link: 'Who persuades Ben Rogers to take a turn with the whitewash brush?',
  },
  {
    title: 'Emma', author: 'Jane Austen', source: 158,
    scenes: [
      ['A wedding leaves a young woman feeling lonely.', 'Her former governess has married a neighbour.'],
      ['A father worries about a wedding cake.', 'He tries to persuade guests to avoid eating it for their health.'],
      ['A young woman takes credit for a marriage.', 'A family friend doubts she did anything to bring the couple together.'],
    ],
    cast: ['Mr Knightley', 'Emma Woodhouse', 'Harriet Smith', 'Mr Elton'],
    quote: 'If I loved you less, I might be able to talk about it more.',
    link: 'Who rebukes Emma for embarrassing Miss Bates on Box Hill?',
  },
];

export const sampleBook = {
  title: 'Pride and Prejudice',
  people: [
    {name: 'Charlotte Lucas', reminder: 'She values security in marriage. She is Elizabeth’s close friend. She accepts Mr Collins.'},
    {name: 'Mr Collins', reminder: 'He is proud of his patroness. He will inherit Longbourn. Elizabeth refuses his proposal.'},
    {name: 'Jane Bennet', reminder: 'She looks for the best in everyone. She falls ill at Netherfield. She is the eldest Bennet sister.'},
    {name: 'Mr Darcy', reminder: 'He makes a poor first impression. He is Bingley’s wealthy friend. His estate is Pemberley.'},
    {name: 'Elizabeth Bennet', reminder: 'She enjoys laughing at absurdities. She walks to Netherfield to visit Jane. She refuses Mr Collins.'},
  ],
  total: 61,
  scenes: [
    {number: 3, text: 'At the assembly, Darcy declines to dance with Elizabeth.'},
    {number: 7, text: 'Elizabeth walks across muddy fields to visit her sick sister.'},
    {number: 18, text: 'Darcy and Elizabeth dance at the Netherfield ball.'},
    {number: 19, text: 'Mr Collins proposes to Elizabeth after breakfast.'},
    {number: 34, text: 'At Hunsford, Darcy makes his first proposal.'},
    {number: 43, text: 'Elizabeth tours Pemberley with the Gardiners.'},
    {number: 56, text: 'Lady Catherine calls at Longbourn to demand a promise.'},
  ],
};
