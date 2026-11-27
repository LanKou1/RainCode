Pod::Spec.new do |s|
  s.name = 'RainCodeAppIcon'
  s.version = '1.0.0'
  s.summary = 'Switches RainCode between its light and dark home screen icons.'
  s.author = 'RainCode'
  s.homepage = 'https://github.com/LanKou1/RainCode'
  s.platform = :ios, '18.0'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
