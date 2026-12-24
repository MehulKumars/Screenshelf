# Wraps TryTests.swift in a project Xcode can run. Usage: ruby make_project.rb <folder>
require "xcodeproj"

folder = File.expand_path(ARGV.fetch(0))
project = Xcodeproj::Project.new(File.join(folder, "Try.xcodeproj"))
target = project.new_target(:ui_test_bundle, "Try", :ios, "16.4", nil, :swift)
target.add_file_references([project.new_file(File.join(__dir__, "TryTests.swift"))])
target.build_configurations.each do |c|
  c.build_settings.merge!(
    "PRODUCT_BUNDLE_IDENTIFIER" => "com.mehulkumars.screenshelf.try", "GENERATE_INFOPLIST_FILE" => "YES", "SWIFT_VERSION" => "5.0",
    "CODE_SIGN_IDENTITY" => "-", "CODE_SIGN_STYLE" => "Manual", "TARGETED_DEVICE_FAMILY" => "1"
  )
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_test_target(target)
scheme.save_as(project.path, "Try")
