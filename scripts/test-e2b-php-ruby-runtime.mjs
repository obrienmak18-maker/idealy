import assert from "node:assert/strict";
import { runWorkspaceBuildInSandbox } from "../lib/idealy/runtime/e2b.ts";

const originalApiKey = process.env.E2B_API_KEY;
delete process.env.E2B_API_KEY;

const build = (files) => runWorkspaceBuildInSandbox(files);
const file = (path, content = "") => ({ path, content });

try {
  const laravel = await build([
    file("composer.json", JSON.stringify({ require: { php: "^8.2", "laravel/framework": "^12.0" } })),
    file("composer.lock", "{}"),
    file("artisan", "<?php // Laravel CLI entry point"),
    file("bootstrap/app.php", "<?php // Laravel application bootstrap"),
    file("app/Models/Project.php", "<?php class Project {}"),
  ]);
  assert.equal(laravel.status, "not-configured");
  assert.equal(laravel.runtime, "php");
  assert.match(laravel.error ?? "", /E2B_API_KEY/);

  const phpWithoutComposer = await build([
    file("src/hello.php", "<?php echo 'hello';"),
  ]);
  assert.equal(phpWithoutComposer.status, "not-configured");
  assert.equal(phpWithoutComposer.runtime, "php");

  const rails = await build([
    file("Gemfile", 'source "https://rubygems.org"\ngem "rails", "~> 8.0"\n'),
    file("Gemfile.lock", "GEM\n  specs:\n"),
    file("config/application.rb", "module Sample; class Application < Rails::Application; end; end"),
    file("bin/rails", "#!/usr/bin/env ruby"),
    file("app/models/project.rb", "class Project; end"),
  ]);
  assert.equal(rails.status, "not-configured");
  assert.equal(rails.runtime, "ruby");
  assert.match(rails.error ?? "", /E2B_API_KEY/);

  const rubyWithoutBundler = await build([
    file("lib/hello.rb", "puts 'hello'"),
  ]);
  assert.equal(rubyWithoutBundler.status, "not-configured");
  assert.equal(rubyWithoutBundler.runtime, "ruby");

  const mixed = await build([
    file("composer.json", JSON.stringify({ require: { php: "^8.2" } })),
    file("index.php", "<?php echo 'hello';"),
    file("Gemfile", 'source "https://rubygems.org"\n'),
    file("app.rb", "puts 'hello'"),
  ]);
  assert.equal(mixed.status, "not-configured");
  assert.equal(mixed.runtime, "multi");
  assert.match(mixed.error ?? "", /E2B_API_KEY/);

  const malformedComposer = await build([
    file("composer.json", "{"),
    file("index.php", "<?php echo 'hello';"),
  ]);
  assert.equal(malformedComposer.status, "failed");
  assert.match(malformedComposer.error ?? "", /Invalid composer\.json/);

  console.log("E2B PHP/Ruby detection contract passed without contacting E2B.");
} finally {
  if (originalApiKey === undefined) delete process.env.E2B_API_KEY;
  else process.env.E2B_API_KEY = originalApiKey;
}
