require 'appium_lib_core'

# find_element(:xpath, "//a.Row[@text='in a comment']")
TITLE = [:xpath, '//a.Text[@text="Title"]'].freeze
PAGE = { xpath: '//a.Text[@text="Title"]' }.freeze
SAVED_TOAST = [:xpath, '//*[@text="Saved"]'].freeze

def calls(name)
  @driver.find_element(:xpath, '//a.List/a.Row').click
  @driver.find_elements(:xpath, '//a.List/a.Row')
  @driver.find_element :xpath, "//a.Row[@text='#{name}']"
  @driver.find_element(xpath: "//a.Row[@text='#{name.fetch("a")}']")
  @driver.find_element(:xpath => '//a.Row[@text="it\'s"]')
  @driver.find_element(:xpath, '//a.Row[@text="%s"]' % name)
  @driver.find_element('xpath', '//a.Row')
  row = @driver.find_element(:id, 'row')
  row.find_element(:xpath, './/a.Cell')
  @driver.find_element(:xpath, '//a.Row' + name)
  names.grep(/it's "quoted/).each { |n| @driver.find_element(:xpath, "//a.Row[@text='a']") }
  text = <<~TEXT
    :xpath, "//a.Row[@text='in a heredoc']"
  TEXT
  exists { find_element(:xpath, '//div[1]') } unless text
end
