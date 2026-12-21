/**
 * Demonstration content, written for this project. None of it is an official syllabus, past question or textbook extract.
 */
export interface DemoQuestion {
  type: "MCQ" | "MULTI_SELECT" | "TRUE_FALSE" | "NUMERIC" | "SHORT" | "STRUCTURED" | "ESSAY";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  marks?: number;
  stem: string;
  options?: string[];
  /** Option indexes, a number, accepted text, or true/false */
  answer?: number[] | number | string[] | boolean;
  tolerance?: number;
  unit?: string;
  explanation: string;
  rubric?: [string, number][];
  modelAnswer?: string;
}
export interface DemoTopic { title: string; objectives: string[]; lesson: { title: string; minutes: number; tier: number; content: string }; questions: DemoQuestion[] }
export interface DemoSubject { subject: string; course: string; description: string; topics: DemoTopic[] }

const r = String.raw;

export const DEMO_SUBJECTS: DemoSubject[] = [
  {
    subject: "mathematics", course: "Mathematics foundations", description: "Four core topics with worked examples.",
    topics: [
      {
        title: "Percentages and ratio", objectives: ["Find a percentage of a quantity", "Calculate profit and loss per cent", "Share an amount in a given ratio"],
        lesson: { title: "Percentages in the market", minutes: 12, tier: 0, content: r`## What you will learn

How to find a percentage of an amount, and how to work out profit per cent.

## Percent means "out of 100"

$25\%$ is the same as $\frac{25}{100}$ or $0.25$. To find a percentage of an amount, multiply.

**Example.** Find $15\%$ of $\$80$.

$$\frac{15}{100}\times 80 = 12$$

So $15\%$ of $\$80$ is $\$12$.

## Profit per cent

Always compare the profit with the **cost price**, not the selling price.

$$\text{Profit \%} = \frac{\text{selling price} - \text{cost price}}{\text{cost price}}\times 100$$

**Example.** Musu buys a bag of rice for $\$20$ and sells it for $\$25$.

1. Profit $= 25 - 20 = 5$
2. Profit $\% = \frac{5}{20}\times 100 = 25\%$

## Sharing in a ratio

To share $\$60$ in the ratio $2:3$, add the parts: $2+3=5$. One part is $60 \div 5 = 12$. The shares are $2\times12=24$ and $3\times12=36$.

## Common mistakes

- Dividing by the selling price when finding profit per cent.
- Forgetting to add the parts of a ratio before dividing.

## Check yourself

1. Find $30\%$ of $250$.
2. A phone costs $\$40$ and sells for $\$50$. What is the profit per cent?

**Answers:** 1) $75$  2) $25\%$` },
        questions: [
          { type: "MCQ", difficulty: "EASY", stem: r`What is $20\%$ of $\$150$?`, options: [r`$\$20$`, r`$\$30$`, r`$\$35$`, r`$\$130$`], answer: [1], explanation: r`$\frac{20}{100}\times150=30$. Choosing $\$130$ comes from subtracting 20 instead of finding $20\%$.` },
          { type: "NUMERIC", difficulty: "MEDIUM", marks: 2, stem: r`Fatu buys mangoes for $\$40$ and sells them all for $\$52$. What is her profit per cent?`, answer: 30, tolerance: 0, unit: "%", explanation: r`Profit is $52-40=12$. Compare with the cost price: $\frac{12}{40}\times100=30\%$.` },
          { type: "MCQ", difficulty: "MEDIUM", stem: r`$\$90$ is shared between Kofi and Ama in the ratio $4:5$. How much does Ama get?`, options: [r`$\$40$`, r`$\$45$`, r`$\$50$`, r`$\$72$`], answer: [2], explanation: r`There are $4+5=9$ parts, so one part is $\$10$. Ama has 5 parts, which is $\$50$.` },
          { type: "MCQ", difficulty: "HARD", marks: 2, stem: r`A radio is reduced by $20\%$ to $\$64$. What was the original price?`, options: [r`$\$76.80$`, r`$\$80$`, r`$\$84$`, r`$\$51.20$`], answer: [1], explanation: r`$\$64$ is $80\%$ of the original, so the original is $64\div0.8=80$. Adding $20\%$ to 64 gives $76.80$, which is the common mistake.` },
        ],
      },
      {
        title: "Linear equations", objectives: ["Solve equations in one unknown", "Form an equation from a word problem", "Solve simultaneous equations by elimination"],
        lesson: { title: "Solving linear equations", minutes: 12, tier: 0, content: r`## What you will learn

How to solve an equation such as $3x + 5 = 20$, and how to solve two equations together.

## Keep the balance

An equation is like a market scale. Whatever you do to one side, do to the other.

**Example.** Solve $3x + 5 = 20$.

1. Subtract 5 from both sides: $3x = 15$
2. Divide both sides by 3: $x = 5$

Check: $3(5)+5 = 20$. Correct.

## Two equations, two unknowns

**Example.** Solve $x + y = 10$ and $x - y = 4$.

1. Add the equations: $2x = 14$, so $x = 7$
2. Put $x = 7$ in the first: $7 + y = 10$, so $y = 3$

## Common mistakes

- Changing one side only.
- Losing a minus sign when opening brackets: $-2(x-3) = -2x + 6$, not $-2x - 6$.

## Check yourself

Solve $4x - 7 = 13$. **Answer:** $x = 5$` },
        questions: [
          { type: "NUMERIC", difficulty: "EASY", stem: r`Solve $5x - 3 = 22$.`, answer: 5, explanation: r`Add 3: $5x=25$. Divide by 5: $x=5$.` },
          { type: "MCQ", difficulty: "MEDIUM", stem: r`Expand $-3(x - 4)$.`, options: [r`$-3x-12$`, r`$-3x+12$`, r`$-3x-4$`, r`$3x+12$`], answer: [1], explanation: r`$-3\times x=-3x$ and $-3\times-4=+12$. Two negatives multiply to a positive.` },
          { type: "NUMERIC", difficulty: "MEDIUM", marks: 2, stem: r`If $x + y = 12$ and $x - y = 2$, find $x$.`, answer: 7, explanation: r`Adding the equations gives $2x=14$, so $x=7$.` },
          { type: "STRUCTURED", difficulty: "HARD", marks: 6, stem: r`A taxi driver charges a fixed fee of $\$a$ plus $\$b$ for each kilometre. A 5 km trip costs $\$11$ and an 8 km trip costs $\$17$.

(a) Write two equations in $a$ and $b$.

(b) Solve them to find $a$ and $b$.

(c) Find the cost of a 12 km trip.`, explanation: r`Subtract the equations to remove $a$, then substitute back.`, rubric: [[r`Writes $a+5b=11$`, 1], [r`Writes $a+8b=17$`, 1], [r`Eliminates one unknown correctly, for example $3b=6$`, 1], [r`Finds $b=2$ and $a=1$`, 2], [r`Finds the 12 km cost as $\$25$`, 1]], modelAnswer: r`(a) $a+5b=11$ and $a+8b=17$.

(b) Subtracting: $3b=6$, so $b=2$. Then $a=11-10=1$.

(c) Cost $=1+12(2)=\$25$.` },
        ],
      },
      {
        title: "Probability", objectives: ["Calculate the probability of a single event", "Use the complement of an event", "Combine independent events"],
        lesson: { title: "Probability step by step", minutes: 10, tier: 1, content: r`## What you will learn

How to measure chance with a number from 0 to 1.

## The basic rule

$$P(\text{event}) = \frac{\text{number of favourable outcomes}}{\text{total number of equally likely outcomes}}$$

**Example.** A bag has 3 red and 5 blue beads. The probability of picking red is $\frac{3}{8}$.

## "Not" an event

$P(\text{not } A) = 1 - P(A)$. The probability of **not** picking red is $1-\frac38=\frac58$.

## Two independent events

When one event does not affect the other, multiply. Two fair coins both land heads with probability $\frac12\times\frac12=\frac14$.

## Common mistakes

- Adding when you should multiply for "both".
- Forgetting that the total changes if the first item is **not** put back.

## Check yourself

A fair die is thrown. What is the probability of a number greater than 4? **Answer:** $\frac{2}{6}=\frac13$` },
        questions: [
          { type: "MCQ", difficulty: "EASY", stem: "A bag holds 4 green and 6 yellow balls. One ball is picked at random. What is the probability that it is green?", options: [r`$\frac{4}{6}$`, r`$\frac{2}{5}$`, r`$\frac{3}{5}$`, r`$\frac{1}{4}$`], answer: [1], explanation: r`There are 10 balls, so the probability is $\frac{4}{10}=\frac25$. $\frac46$ compares green with yellow, not with the total.` },
          { type: "TRUE_FALSE", difficulty: "EASY", stem: r`If the probability of rain is $0.3$, the probability of no rain is $0.7$.`, answer: true, explanation: r`The two probabilities add up to 1: $1-0.3=0.7$.` },
          { type: "NUMERIC", difficulty: "HARD", marks: 3, stem: "A box has 5 good bulbs and 3 faulty bulbs. Two are taken one after the other **without** replacement. What is the probability that both are good? Give a fraction, or a decimal to 3 places.", answer: 0.35714, tolerance: 0.001, explanation: r`First: $\frac58$. Then 4 good bulbs remain out of 7: $\frac47$. Multiply: $\frac{20}{56}=\frac{5}{14}\approx0.357$.` },
        ],
      },
      {
        title: "Mensuration", objectives: ["Find areas of plane shapes", "Find volumes of cuboids and cylinders"],
        lesson: { title: "Area and volume", minutes: 12, tier: 1, content: r`## What you will learn

How to find areas and volumes, and how to choose the right units.

## Areas to know

| Shape | Area |
|---|---|
| Rectangle | $l \times w$ |
| Triangle | $\frac12 \times b \times h$ |
| Circle | $\pi r^2$ |

## Volume

A cuboid has volume $l\times w\times h$. A cylinder has volume $\pi r^2 h$: the area of the circular base times the height.

**Example.** A water tank is a cylinder with radius $1$ m and height $2$ m. Take $\pi = 3.14$.

$$V = 3.14\times1^2\times2 = 6.28\text{ m}^3$$

One cubic metre is 1000 litres, so the tank holds $6280$ litres.

## Common mistakes

- Using the diameter in place of the radius.
- Mixing centimetres and metres in one calculation.

## Check yourself

Find the area of a triangle with base 10 cm and height 6 cm. **Answer:** $30\text{ cm}^2$` },
        questions: [
          { type: "NUMERIC", difficulty: "EASY", stem: "Find the area of a triangle with base 14 cm and height 5 cm, in cm².", answer: 35, unit: "cm²", explanation: r`$\frac12\times14\times5=35$.` },
          { type: "MCQ", difficulty: "MEDIUM", stem: r`A circular garden has diameter 14 m. What is its area? Take $\pi=\frac{22}{7}$.`, options: ["44 m²", "154 m²", "616 m²", "88 m²"], answer: [1], explanation: r`The radius is 7 m, so the area is $\frac{22}{7}\times49=154$. Using the diameter as the radius gives 616.` },
          { type: "MULTI_SELECT", difficulty: "MEDIUM", marks: 2, stem: "Which **two** of these are units of volume?", options: ["litre", "cm²", "m³", "kilogram"], answer: [0, 2], explanation: "Litres and cubic metres measure volume. cm² measures area and kilograms measure mass." },
        ],
      },
    ],
  },
  {
    subject: "biology", course: "Biology foundations", description: "Cells, food and inheritance in plain language.",
    topics: [
      {
        title: "Cell structure", objectives: ["Name the parts of plant and animal cells", "State the function of each part"],
        lesson: { title: "Inside a cell", minutes: 10, tier: 0, content: `## What you will learn

The main parts of a cell and the job each one does.

## The cell as a small town

- **Nucleus**: the town council. It controls the cell and holds DNA.
- **Cell membrane**: the gate. It controls what goes in and out.
- **Cytoplasm**: the space where most chemical reactions happen.
- **Mitochondria**: the generators. They release energy during respiration.
- **Ribosomes**: the workshops where proteins are made.

## Plant cells have three extras

1. A **cell wall** of cellulose for support.
2. **Chloroplasts**, where photosynthesis happens.
3. A large permanent **vacuole** filled with cell sap.

## Common mistakes

- Saying the cell wall controls what enters. The **membrane** does that.
- Saying plant cells have no mitochondria. They do, because plants respire too.

## Check yourself

Which part releases energy? **Answer:** the mitochondria.` },
        questions: [
          { type: "MCQ", difficulty: "EASY", stem: "Which structure controls what enters and leaves a cell?", options: ["Cell wall", "Cell membrane", "Nucleus", "Vacuole"], answer: [1], explanation: "The membrane is selectively permeable. The cell wall gives support and lets most small molecules through." },
          { type: "MULTI_SELECT", difficulty: "MEDIUM", marks: 3, stem: "Which **three** structures are found in a green leaf cell but not in an animal cell?", options: ["Chloroplast", "Mitochondrion", "Cell wall", "Large permanent vacuole", "Ribosome"], answer: [0, 2, 3], explanation: "Both kinds of cell have mitochondria and ribosomes. Chloroplasts, a cell wall and a large permanent vacuole are plant features." },
          { type: "SHORT", difficulty: "EASY", stem: "Name the organelle where proteins are made.", answer: ["ribosome", "ribosomes", "the ribosome"], explanation: "Ribosomes join amino acids together to make proteins." },
        ],
      },
      {
        title: "Photosynthesis", objectives: ["State the word equation for photosynthesis", "Explain factors that limit its rate"],
        lesson: { title: "How plants make food", minutes: 10, tier: 0, content: r`## What you will learn

How a cassava leaf uses sunlight to make food, and what can slow it down.

## The equation

$$\text{carbon dioxide} + \text{water} \xrightarrow{\text{light, chlorophyll}} \text{glucose} + \text{oxygen}$$

Chlorophyll is the green pigment that takes in light energy.

## What limits the rate

- **Light intensity**: more light means a faster rate, up to a point.
- **Carbon dioxide concentration**: it is a raw material.
- **Temperature**: enzymes work faster when warm, but very high temperatures damage them.

The factor in shortest supply is the **limiting factor**.

## Common mistakes

- Saying plants respire only at night. They respire all the time; photosynthesis needs light.
- Calling oxygen a raw material. It is a product.

## Check yourself

Why does a plant kept in the dark die? **Answer:** it cannot photosynthesise, so it uses up its stored food.` },
        questions: [
          { type: "MCQ", difficulty: "EASY", stem: "Which gas do plants take in for photosynthesis?", options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], answer: [2], explanation: "Carbon dioxide is a raw material. Oxygen is given out." },
          { type: "TRUE_FALSE", difficulty: "MEDIUM", stem: "Plants respire only at night.", answer: false, explanation: "Plants respire all the time. In daylight photosynthesis is usually faster, which hides it." },
          { type: "STRUCTURED", difficulty: "MEDIUM", marks: 5, stem: "A farmer notices that vegetables under a thick shade tree grow more slowly than those in the open field.\n\n(a) Name the process in the leaves that is most affected.\n\n(b) Explain why shade slows the growth of the vegetables.\n\n(c) State one other factor that could limit the rate of this process.", explanation: "Link less light to less glucose, then to less growth.", rubric: [["Names photosynthesis", 1], ["Says shade reduces light intensity", 1], ["Links less light to a slower rate and less glucose made", 1], ["Links less glucose to less energy or material for growth", 1], ["Names carbon dioxide, temperature or water as another factor", 1]], modelAnswer: "(a) Photosynthesis.\n\n(b) The shade tree reduces the light reaching the leaves. With less light, photosynthesis is slower and less glucose is made. The plants then have less energy and material to build new cells, so they grow slowly.\n\n(c) Carbon dioxide concentration (or temperature, or water supply)." },
        ],
      },
      {
        title: "Genetics", objectives: ["Define gene, allele and genotype", "Predict offspring using a Punnett square"],
        lesson: { title: "How features are inherited", minutes: 12, tier: 1, content: `## What you will learn

How parents pass features to children, and how to predict the result of a cross.

## Key words

- **Gene**: a section of DNA that controls a feature.
- **Allele**: one version of a gene.
- **Genotype**: the alleles an organism has, such as *Aa*.
- **Phenotype**: the feature you can observe.
- **Dominant** alleles show when one copy is present. **Recessive** alleles show only with two copies.

## A worked cross

In humans, *A* is the allele for normal haemoglobin and *S* for sickle haemoglobin. Two parents are both *AS* (carriers).

| | A | S |
|---|---|---|
| **A** | AA | AS |
| **S** | AS | SS |

One in four children is expected to be *SS* and have sickle cell disease. This is a chance for **each** birth, not a promise about four children.

## Common mistakes

- Writing a genotype when the question asks for the phenotype.
- Treating a 1 in 4 chance as "exactly one child in four".

## Check yourself

What are the possible genotypes of children of *AA* and *AS* parents? **Answer:** *AA* and *AS*.` },
        questions: [
          { type: "MCQ", difficulty: "MEDIUM", stem: "Two parents both have the genotype *AS*. What is the probability that a child is *SS*?", options: ["0", "1/4", "1/2", "3/4"], answer: [1], explanation: "The Punnett square gives AA, AS, AS and SS, so one outcome in four is SS." },
          { type: "SHORT", difficulty: "EASY", stem: "What word describes the observable feature produced by a genotype?", answer: ["phenotype", "the phenotype"], explanation: "Genotype is the alleles; phenotype is what you can observe." },
        ],
      },
    ],
  },
  {
    subject: "english-language", course: "English Language skills", description: "Grammar, summary and essay writing.",
    topics: [
      {
        title: "Subject and verb agreement", objectives: ["Match singular and plural subjects with verbs", "Handle phrases that come between subject and verb"],
        lesson: { title: "Making verbs agree", minutes: 8, tier: 0, content: `## What you will learn

How to choose the right verb even when the sentence tries to trick you.

## The rule

A singular subject takes a singular verb. A plural subject takes a plural verb.

- The **boy** *runs*.
- The **boys** *run*.

## Ignore what comes between

Find the real subject first.

- The **basket** of oranges *is* heavy. (One basket.)
- The **teachers** in the school *are* friendly.

## Special cases

- *Each*, *every* and *everyone* are singular: *Everyone **is** here.*
- With *either … or* and *neither … nor*, the verb agrees with the **nearer** subject: *Neither the coach nor the players **were** late.*

## Check yourself

Choose: *The list of names (is / are) on the wall.* **Answer:** *is*, because the subject is *list*.` },
        questions: [
          { type: "MCQ", difficulty: "EASY", stem: "Choose the correct word: *The box of books ____ on the table.*", options: ["are", "is", "were", "have been"], answer: [1], explanation: "The subject is *box*, which is singular. *Of books* only describes it." },
          { type: "MCQ", difficulty: "MEDIUM", stem: "Choose the correct word: *Neither the principal nor the students ____ informed.*", options: ["was", "is", "were", "has been"], answer: [2], explanation: "With *neither … nor*, the verb agrees with the nearer subject, *students*, which is plural." },
          { type: "MCQ", difficulty: "MEDIUM", stem: "Which sentence is correct?", options: ["Each of the girls have a uniform.", "Each of the girls has a uniform.", "Each of the girl have a uniform.", "Each of the girls having a uniform."], answer: [1], explanation: "*Each* is singular, so it takes *has*." },
        ],
      },
      {
        title: "Essay writing", objectives: ["Plan an argument", "Write clear paragraphs with one idea each"],
        lesson: { title: "Planning a strong essay", minutes: 10, tier: 0, content: `## What you will learn

A simple plan that works for most argument essays.

## Five minutes of planning

1. Underline the key words in the question.
2. Decide your position.
3. List three reasons and one example for each.
4. Choose the best order. Put the strongest last.

## Shape of the essay

- **Introduction**: say what the topic is and what you think.
- **Body**: one paragraph for each reason. Begin with the point, explain it, then give an example.
- **Conclusion**: return to your position. Do not add new ideas.

## Linking words

*First, in addition, however, for example, as a result, in conclusion.*

## Common mistakes

- One long paragraph with every idea in it.
- Memorised introductions that do not answer the question.

## Check yourself

What should every body paragraph start with? **Answer:** its main point.` },
        questions: [
          { type: "ESSAY", difficulty: "MEDIUM", marks: 20, stem: "Write an essay of about 250 words on the topic: *Mobile phones should be allowed in secondary schools.* Say whether you agree or disagree and give reasons.", explanation: "Plan before you write, and give each reason its own paragraph.", rubric: [["Content: a clear position with relevant, developed reasons and examples", 6], ["Organisation: introduction, separate paragraphs, conclusion and linking words", 5], ["Expression: varied sentences and suitable vocabulary", 5], ["Mechanical accuracy: grammar, spelling and punctuation", 4]], modelAnswer: "A strong answer states a position in the introduction, gives two or three reasons in separate paragraphs with an example for each (such as research, safety or distraction), answers one opposing view, and ends by restating the position without new ideas." },
        ],
      },
    ],
  },
];
