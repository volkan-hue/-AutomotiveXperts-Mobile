Pod::Spec.new do |s|
  s.name           = 'AxDocumentOcr'
  s.version        = '1.0.0'
  s.summary        = 'On-device registration document OCR'
  s.description    = 'Apple Vision text recognition with text coordinates.'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'AutomotiveXperts'
  s.homepage       = 'https://github.com/volkan-hue/-AutomotiveXperts-Mobile'
  s.platform       = :ios, '15.1'
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.{h,m,mm,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
