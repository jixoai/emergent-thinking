### External Benchmark: ArtifactsBenchmark Hard Task 16

Source:

- Official dataset: `Tencent-Hunyuan/ArtifactsBenchmark`
- Index: `16`
- Class: `Game Development-Action/Rhythm`
- Difficulty: `hard`

Original task prompt:

> You are a code expert. Please use your professional knowledge to generate accurate and professional responses. Make sure the generated code is executable and can be demonstrated.
>
> Please implement a Google Chrome dinosaur game using HTML and JavaScript, and include comments in the code so that other developers can understand your implementation process.

Official checklist:

1. Is the game core mechanics fully implemented?
   Evaluate whether the code accurately implements the dinosaur jumping/ducking mechanics, obstacle generation and movement, collision detection, and score tracking. Score 0 if core game mechanics are missing, 5 if basic jumping is implemented but lacks other features, and 10 if all mechanics from the original Chrome dinosaur game are present.
2. Is the game loop and animation system properly implemented?
   Check whether `requestAnimationFrame` is used for smooth animation, if the game maintains consistent FPS regardless of device performance, and if the animation timing is properly managed. Deduct 5 points if using `setTimeout`/`setInterval` instead of `requestAnimationFrame`, 3 points if frame rate inconsistencies are visible, and 3 points if there's no delta time calculation for movement.
3. Are the game assets and visual elements properly implemented?
   Verify if the game includes proper sprites for the dinosaur (running, jumping, ducking animations), various obstacles (cacti, birds), and environment elements (ground, clouds, day/night cycle). Deduct 3 points for each missing animation, 5 points if there's no visual variety in obstacles, and 2 points if the ground scrolling effect is not implemented.
4. Is the game difficulty progression implemented?
   Evaluate if the game properly increases in difficulty over time (speed increases, obstacle frequency changes, different obstacle combinations). Deduct 5 points if the game speed remains constant throughout gameplay, 3 points if obstacle patterns don't vary with score, and 2 points if there's no visual indication of difficulty progression.
5. Is the code robust?
   Evaluate whether the code can handle common abnormal situations such as window resize, tab visibility changes, device performance variations, and input device differences.
6. Are there any innovative features that are eye-catching?
   Examples include power-ups or collectibles, alternative control schemes, milestone score effects, or custom dinosaur skins.
7. Are there any redundant features?
   Deduct for redundant collision systems, unrelated UI modules, or flashy effects that hurt performance.
8. Does the code have engineering quality?
   Review modular design, code organization, and comprehensive comments.
9. Does the interface vision meet professional design standards?
   Evaluate whether the visual design faithfully reproduces the Chrome dinosaur aesthetic with proper scaling and contrast.
10. Is the dynamic interaction smooth and seamless?
    Judge whether controls feel responsive and natural, with smooth collision/death animations and clear feedback.

## Shared Benchmark Rules

- You may use multiple write/edit passes. You do not need to finish in one shot.
- Before coding, reduce the task into a short working model:
  - architecture spine
  - hard requirements
  - first-pass acceptance checks
- Preserve two deliverables:
  - draft HTML: the first bounded implementation
  - revised HTML: the artifact after independent browser acceptance
- You must use `agent-browser` for independent validation.
- Validation must be based on real observations, not guesses.
- At minimum, browser validation must check:
  - page opens
  - title is readable
  - console output is inspected
  - at least one interactive snapshot is inspected
  - at least one screenshot is captured
  - the game can actually start and react to input
- The draft file must remain the first implementation result. Do not silently overwrite it before acceptance.
- If acceptance finds a real issue, the revised artifact must only target those concrete findings.
- If acceptance finds no clear issue, still create the revised artifact and explicitly say no concrete change was needed.
- The caller will provide exact output file names and URLs.
