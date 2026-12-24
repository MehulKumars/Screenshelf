Pod::Spec.new do |s|
  s.name           = 'ScreenshotReader'
  s.version        = '1.0.0'
  s.summary        = 'Finds and reads screenshots on the device'
  s.description    = 'Finds screenshots in the photo library and reads their text and contents with Vision, on the device'
  s.author         = ''
  s.homepage       = 'https://github.com/MehulKumars/Screenshelf'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.frameworks = 'Photos', 'Vision', 'ImageIO'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
