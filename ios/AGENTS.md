# iPhone design

Use the original app2 Jobs interface and its design system. The user explicitly requested the original design after rejecting a stock SwiftUI replacement.

- Keep the supplied Marcellus and Mona Sans font files unchanged. Use `textStyle`, tokens and `DesignScale`.
- Keep the original painted assets, paper grounds, brush controls, job tabs, spacing and page layouts. No SF Symbols, system Forms/Lists/TabViews or Liquid Glass for app controls.
- Original screens live under `JoblessPeople/Jobs/`; shared design components and tokens support those screens. Keep navigation limited to Jobs and application settings.
- Review original references in `~/morrow-review/app2/app/AppIdea2Tests/__Snapshots__/JobsSnapshotTests/`. The original repositories remain read-only.
- The XcodeGen spec is `project.yml`. Regenerate after adding files. Run the iPhone tests and verify the app builds before device installation.
